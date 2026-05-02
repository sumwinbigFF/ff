import { useGetMe, useGetMyReferrals } from "@workspace/api-client-react";
import { ReferralImpact } from "@/components/referral-impact";
import { OfferSlab } from "@/components/offer-slab";
import { Sparkles, Lock, ChefHat } from "lucide-react";
import { useI18n, CATEGORY_KEYS } from "@/lib/i18n";

// PDF#3 §3 — Architect Dashboard. Single page that surfaces everything an
// Architect can do to compound: referral impact + tier progress + the
// Hosted Menu (gated to Master Architects). The page gracefully degrades
// for users who haven't founded yet, showing what they're working toward.
export default function ArchitectDashboard() {
  const { data: me, isLoading: meLoading } = useGetMe();
  const { data: referrals, isLoading: refLoading } = useGetMyReferrals();

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
        <header className="space-y-1">
          <p className="font-eyebrow text-[11px] text-muted-foreground">Your control room</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold flex items-center gap-2">
            Architect Dashboard
            {me?.masterArchitect && <Sparkles className="w-6 h-6 text-amber-500" />}
            {me?.isElite && (
              <span
                data-testid="architect-elite-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 border border-amber-500/40 font-eyebrow text-[10px]"
              >
                <Sparkles className="w-3 h-3" /> FineFeud Elite
              </span>
            )}
          </h1>
          <p className="text-muted-foreground text-sm max-w-xl">
            Track every rival you've recruited, see how their plates are landing, and unlock your Hosted Menu when you hit Master tier.
          </p>
        </header>

        {meLoading || refLoading || !me || !referrals ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
            Loading your Architect data…
          </div>
        ) : (
          <>
            <ReferralImpact data={referrals} meId={me.id} />

            {/* PDF#4 §4 — Monthly Chef Badge surface (placeholder until
                category leaderboards are wired). Renders all 6 categories
                with a "stay tuned" line so the user understands what
                they're competing for once Top-100 unlocks per category. */}
            <ChefBadgeSection isElite={!!me.isElite} />


            <section
              className="space-y-3"
              data-testid="section-hosted-menu"
            >
              {me.masterArchitect ? (
                <OfferSlab architectUserId={me.id} editable />
              ) : (
                <div className="rounded-2xl border border-dashed border-foreground/20 bg-secondary/30 p-5 flex items-start gap-3">
                  <div className="rounded-xl bg-amber-500/15 text-amber-700 p-2">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <h3 className="font-display text-lg font-semibold">Hosted Menu — locked</h3>
                    <p className="text-sm text-muted-foreground">
                      Sell digital products or run paid sessions to your Arena audience once you hit
                      Master Architect (5 referrals). You're at <span className="font-semibold text-foreground">{me.referralCount}</span>.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function ChefBadgeSection({ isElite }: { isElite: boolean }) {
  const { t } = useI18n();
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 space-y-3"
      data-testid="chef-badges"
    >
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <ChefHat className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-base leading-tight">Monthly Chef Badges</h3>
          <p className="text-xs text-muted-foreground">
            Top 10 per category every month. {isElite ? "You're tracking all six." : "Elite unlocks per-category Top-100."}
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {CATEGORY_KEYS.map((c) => (
          <li
            key={c}
            data-testid={`chef-badge-${c}`}
            className="rounded-xl border border-border bg-background p-2.5 text-xs"
          >
            <p className="font-semibold leading-tight">{t(`category.${c}`)}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {isElite ? "Tracking…" : "Locked"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
