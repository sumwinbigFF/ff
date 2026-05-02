import { useGetMe, useGetMyReferrals } from "@workspace/api-client-react";
import { ReferralImpact } from "@/components/referral-impact";
import { OfferSlab } from "@/components/offer-slab";
import { Sparkles, Lock } from "lucide-react";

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
