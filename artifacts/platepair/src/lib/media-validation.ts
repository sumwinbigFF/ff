import { useEffect, useRef, useState } from "react";

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 60;

const VIDEO_EXT = /\.(mp4|mov|webm|m4v|avi|mkv)(\?|#|$)/i;
const IMAGE_EXT = /\.(jpg|jpeg|png|gif|webp|avif|heic)(\?|#|$)/i;

export type MediaKind = "video" | "image" | "unknown";
export type MediaStatus = "idle" | "checking" | "ok" | "warn" | "error";

export type MediaProbe = {
  status: MediaStatus;
  kind: MediaKind;
  bytes: number | null;
  durationSec: number | null;
  message: string | null;
};

function classifyByUrl(url: string): MediaKind {
  if (VIDEO_EXT.test(url)) return "video";
  if (IMAGE_EXT.test(url)) return "image";
  return "unknown";
}

async function headProbe(
  url: string,
  signal: AbortSignal,
  timeoutMs = 6000,
): Promise<{ bytes: number | null; contentType: string | null }> {
  // Belt-and-suspenders timeout: even if the outer effect doesn't abort
  // (e.g. unmount race), this guarantees the fetch can't hang forever
  // and keep the form stuck in "checking" — which would deadlock submit.
  const ctl = new AbortController();
  const onOuterAbort = () => ctl.abort();
  signal.addEventListener("abort", onOuterAbort);
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "HEAD", mode: "cors", signal: ctl.signal });
    if (!res.ok) return { bytes: null, contentType: null };
    const len = res.headers.get("content-length");
    return {
      bytes: len ? Number(len) : null,
      contentType: res.headers.get("content-type"),
    };
  } catch {
    return { bytes: null, contentType: null };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onOuterAbort);
  }
}

function videoDurationProbe(url: string, timeoutMs = 8000): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.crossOrigin = "anonymous";
    let done = false;
    const finish = (val: number | null) => {
      if (done) return;
      done = true;
      v.src = "";
      v.removeAttribute("src");
      resolve(val);
    };
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => finish(null);
    setTimeout(() => finish(null), timeoutMs);
    v.src = url;
  });
}

/**
 * Probes a pasted media URL for size + (if video) duration. Failures from
 * cross-origin restrictions degrade to a soft "warn" rather than blocking
 * submission — third-party hosts (Imgur, Discord CDN, etc.) often strip
 * CORS, so we never want a missing header to be fatal.
 *
 * Hard "error" only fires when we *did* read the metadata and it exceeds
 * the limit. That keeps the gate honest without false-positives.
 */
export function useMediaProbe(url: string): MediaProbe {
  const [probe, setProbe] = useState<MediaProbe>({
    status: "idle",
    kind: "unknown",
    bytes: null,
    durationSec: null,
    message: null,
  });
  const reqRef = useRef(0);

  useEffect(() => {
    // Generation token bumps on EVERY effect run — including the early
    // returns below — so any in-flight async work from a prior URL can
    // no longer commit to state. This is the fix for the rapid-typing
    // race where a stale probe could overwrite a fresh empty/invalid
    // input.
    const myReq = ++reqRef.current;
    const ctl = new AbortController();

    const trimmed = url.trim();
    if (!trimmed) {
      setProbe({ status: "idle", kind: "unknown", bytes: null, durationSec: null, message: null });
      return () => ctl.abort();
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setProbe({ status: "error", kind: "unknown", bytes: null, durationSec: null, message: "Not a valid URL." });
      return () => ctl.abort();
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      setProbe({ status: "error", kind: "unknown", bytes: null, durationSec: null, message: "URL must start with http:// or https://." });
      return () => ctl.abort();
    }

    const t = setTimeout(async () => {
      if (myReq !== reqRef.current) return;
      setProbe((p) => ({ ...p, status: "checking", message: "Checking link…" }));

      const head = await headProbe(trimmed, ctl.signal);
      if (myReq !== reqRef.current) return;

      let kind: MediaKind = classifyByUrl(trimmed);
      if (kind === "unknown" && head.contentType) {
        if (head.contentType.startsWith("video/")) kind = "video";
        else if (head.contentType.startsWith("image/")) kind = "image";
      }

      const cap = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (head.bytes !== null && head.bytes > cap) {
        const mb = (head.bytes / (1024 * 1024)).toFixed(1);
        const capMb = (cap / (1024 * 1024)).toFixed(0);
        setProbe({
          status: "error",
          kind,
          bytes: head.bytes,
          durationSec: null,
          message: `File is ${mb} MB — over the ${capMb} MB limit.`,
        });
        return;
      }

      if (kind === "video") {
        const dur = await videoDurationProbe(trimmed);
        if (myReq !== reqRef.current) return;
        if (dur !== null && dur > MAX_VIDEO_SECONDS) {
          setProbe({
            status: "error",
            kind,
            bytes: head.bytes,
            durationSec: dur,
            message: `Video is ${Math.round(dur)}s — keep it to ${MAX_VIDEO_SECONDS}s or less.`,
          });
          return;
        }
        if (dur === null && head.bytes === null) {
          setProbe({
            status: "warn",
            kind,
            bytes: null,
            durationSec: null,
            message: "Couldn't read this host's metadata — make sure the file is under 100 MB and 60 s.",
          });
          return;
        }
        setProbe({
          status: "ok",
          kind,
          bytes: head.bytes,
          durationSec: dur,
          message: dur ? `Video looks good — ${Math.round(dur)}s.` : "Video link looks good.",
        });
        return;
      }

      if (head.bytes === null && kind === "unknown") {
        setProbe({
          status: "warn",
          kind,
          bytes: null,
          durationSec: null,
          message: "Couldn't preview this link — double-check it opens publicly.",
        });
        return;
      }

      setProbe({
        status: "ok",
        kind,
        bytes: head.bytes,
        durationSec: null,
        message: head.bytes
          ? `Looks good — ${(head.bytes / (1024 * 1024)).toFixed(1)} MB.`
          : "Link looks good.",
      });
    }, 350);

    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [url]);

  return probe;
}
