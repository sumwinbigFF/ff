import { useEffect, useState } from "react";
import { useUser } from "@clerk/react";
import { useGetMe } from "@workspace/api-client-react";
import { Sparkles, Crown, Loader2, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

const COLLAPSE_KEY = "ff_arena_convert_collapsed";

// PDF#6 — Compact Bagel/Eclair conversion widget rendered inside the
// Arena (challenge page) for non-Elite signed-in users. This is the
// embedded conversion surface required alongside the bigger /architect
// tiles. Hidden for guests (the gate-sheet handles them) and for users
// who already have Elite.
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
type Pack = "bagel" | "eclair";

export function ArenaConvertWidget() {
  const { isSignedIn } = useUser();
  const { data: me } = useGetMe();
  const [busy, setBusy] = useState<Pack | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  if (!isSignedIn || !me || me.isElite) return null;

  async function buy(pack: Pack) {
    setBusy(pack);
    setErr(null);
    try {
      const r = await fetch(`${basePath}/api/checkout/elite-pack`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pack }),
      });
      if (r.status === 503) {
        setErr("Bagel/Eclair purchases are coming online soon.");
        return;
      }
      const data = (await r.json()) as { url?: string; error?: string };
      if (!r.ok || !data.url) {
        setErr(data.error || "Could not start checkout.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setErr("Could not start checkout.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      data-testid="arena-convert-widget"
      className="border-b border-border bg-gradient-to-r from-amber-500/5 via-amber-500/10 to-transparent"
    >
      <div className="container mx-auto px-4 py-2 flex flex-wrap items-center gap-3">
        <span className="font-eyebrow text-[10px] text-amber-700 inline-flex items-center gap-1">
          <Crown className="w-3 h-3" /> UPGRADE
        </span>
        {collapsed ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-[11px] gap-1 text-amber-800 hover:bg-amber-500/10 hover:text-amber-800 ml-auto"
            onClick={() => setCollapsed(false)}
            data-testid="arena-convert-expand"
            aria-label="Expand upgrade options"
          >
            Show Bagel + Eclair <ChevronDown className="w-3 h-3" />
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              className="rounded-full h-7 text-[11px] gap-1.5 border-amber-500/40 text-amber-800 hover:bg-amber-500/10 hover:text-amber-800"
              onClick={() => buy("bagel")}
              disabled={busy !== null}
              data-testid="arena-bagel-cta"
            >
              {busy === "bagel" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
              Bagel — $5 / 30d Vibe+
            </Button>
            <Button
              size="sm"
              className="rounded-full h-7 text-[11px] gap-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:opacity-90"
              onClick={() => buy("eclair")}
              disabled={busy !== null}
              data-testid="arena-eclair-cta"
            >
              {busy === "eclair" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crown className="w-3 h-3" />}
              Eclair — $10 / 30d Full Elite
            </Button>
            {err && <span className="text-[11px] text-muted-foreground">{err}</span>}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 ml-auto text-amber-800 hover:bg-amber-500/10 hover:text-amber-800"
              onClick={() => setCollapsed(true)}
              data-testid="arena-convert-collapse"
              aria-label="Collapse upgrade options"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
