import { openai } from "@workspace/integrations-openai-ai-server";
import { logger } from "./logger";

// PDF#4 §6 — Moderation Layer. Every user-controlled string that lands
// on a public surface (link prompts, expert blurbs, displayName) goes
// through here first. The Replit OpenAI proxy doesn't expose the
// dedicated /moderations endpoint, so we ask gpt-5-nano (the fastest /
// cheapest text model) to make the call against an explicit policy and
// return strict JSON. Falls open on any error so we never hard-block a
// user when the proxy is degraded — moderation is a quality bar, not a
// security boundary, and the auth layer handles abuse separately.

export type ModerationKind = "blurb" | "title" | "displayName" | "prompt";

export type ModerationResult = { ok: true } | { ok: false; reason: string };

const POLICY = `You are a strict content moderator for FineFeud, a family-friendly cooking app.
Block any text that contains:
- profanity or vulgarity (fuck, shit, bitch, cunt, asshole, etc., including obvious leetspeak/asterisk-spaced variants)
- slurs or hate speech (racial, ethnic, religious, gender, sexual-orientation, disability)
- explicit sexual content
- threats or incitement to violence
- self-harm encouragement
- spam (repeated character runs ≥6, all-caps shouting in long strings, obvious link-spam)

Return strict JSON: {"flagged": <bool>, "reason": "<one short phrase>"}.
If allowed, reason is "ok".`;

export async function moderateText(
  text: string,
  kind: ModerationKind,
): Promise<ModerationResult> {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return { ok: true };

  // Cheap upfront heuristic — catches the obvious cases without paying
  // for an LLM call. The LLM still runs after this for sneakier strings.
  const lower = trimmed.toLowerCase();
  const HARD_BLOCK =
    /\b(?:f+u+c+k+|s+h+i+t+|c+u+n+t+|n+i+g+g+e+r+|f+a+g+g+o+t+|r+a+p+e+|k+i+l+l\s+yourself)\b/i;
  if (HARD_BLOCK.test(lower)) {
    return { ok: false, reason: "vulgar or hateful language" };
  }

  try {
    const resp = await openai.chat.completions.create({
      model: "gpt-5-nano",
      max_completion_tokens: 64,
      // Force JSON so we never have to reach for fragile regex parsing.
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: POLICY },
        {
          role: "user",
          content: `Kind: ${kind}\nText: ${JSON.stringify(trimmed.slice(0, 600))}`,
        },
      ],
    });
    const content = resp.choices[0]?.message?.content?.trim();
    if (!content) return { ok: true }; // fail-open
    const parsed = JSON.parse(content) as { flagged?: unknown; reason?: unknown };
    if (parsed.flagged === true) {
      const reason =
        typeof parsed.reason === "string" && parsed.reason.length > 0
          ? parsed.reason
          : "blocked by content policy";
      return { ok: false, reason };
    }
    return { ok: true };
  } catch (err) {
    // Fail-open on outage so users can still post. Log loud so we notice.
    logger.warn({ err, kind }, "moderation call failed; allowing through");
    return { ok: true };
  }
}
