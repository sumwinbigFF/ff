import { useState } from "react";
import { useUser } from "@clerk/react";
import { useGetMe } from "@workspace/api-client-react";
import { Sparkles, Crown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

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
      <div className="container mx-auto px-4 py-2.5 flex flex-wrap items-center gap-3">
        <span className="font-eyebrow text-[10px] text-amber-700 inline-flex items-center gap-1">
          <Crown className="w-3 h-3" /> UPGRADE
        </span>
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
          Eclair — $10 / Full Elite
        </Button>
        {err && <span className="text-[11px] text-muted-foreground">{err}</span>}
      </div>
    </div>
  );
}
