import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useUser } from "@clerk/react";
import { useGetMe } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Crown, ChefHat, Scale, ArrowRight, Sparkles, Lock, Swords, Share2, Trophy,
} from "lucide-react";

type Phase = "pending" | "prep" | "voting" | "outcome" | "closed";
type Role = "founder" | "partner" | "judge" | "judge_b";

type Battle = {
  id: number;
  title: string;
  role: Role;
  phase: Phase;
  visibility: "public" | "private";
  coverImage: string | null;
  sponsorName: string | null;
  inviteToken: string | null;
  partnerFilled: boolean;
  judgeFilled: boolean;
  judgeBFilled: boolean;
  startAt: string;
  prepEndAt: string;
  voteEndAt: string;
  endAt: string;
  primaryLabel: string;
  primaryHref: string;
};

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function roleMeta(role: Role) {
  switch (role) {
    case "founder": return { Icon: Crown, label: "Founder", tone: "text-primary bg-primary/10" };
    case "partner": return { Icon: ChefHat, label: "Competitor", tone: "text-accent bg-accent/15" };
    case "judge":   return { Icon: Scale, label: "Judge A", tone: "text-amber-700 bg-amber-500/15" };
    case "judge_b": return { Icon: Scale, label: "Judge B", tone: "text-amber-700 bg-amber-500/15" };
  }
}

function phaseTone(phase: Phase) {
  switch (phase) {
    case "pending": return "bg-foreground/85 text-background";
    case "prep":    return "bg-primary text-primary-foreground";
    case "voting":  return "bg-accent text-accent-foreground";
    case "outcome": return "bg-amber-500 text-white";
    case "closed":  return "bg-muted text-muted-foreground";
  }
}

function phaseLabel(phase: Phase) {
  switch (phase) {
    case "pending": return "Recruiting";
    case "prep":    return "Cook now";
    case "voting":  return "Voting";
    case "outcome": return "Outcome";
    case "closed":  return "Closed";
  }
}

type InviteRole = "partner" | "judge_a" | "judge_b";

function buildRoleInviteUrl(token: string, role: InviteRole): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}${import.meta.env.BASE_URL}invite/${token}?role=${role}`;
}

function inviteRoleLabel(role: InviteRole): string {
  return role === "partner" ? "Competitor" : role === "judge_a" ? "Judge A" : "Judge B";
}

function BattleRow({ b }: { b: Battle }) {
  const { toast } = useToast();
  const meta = roleMeta(b.role);
  const Icon = meta.Icon;

  // 2-Judge spec §2: name the missing slot. Founders own partner + judge_a.
  // The Partner (Competitor) owns judge_b. We surface the tile only when the
  // viewer is the responsible recruiter for that slot.
  const missingRole: InviteRole | null = (() => {
    if (b.phase !== "pending" || !b.inviteToken) return null;
    if (b.role === "founder") {
      if (!b.partnerFilled) return "partner";
      if (!b.judgeFilled) return "judge_a";
      return null;
    }
    if (b.role === "partner" && !b.judgeBFilled) return "judge_b";
    return null;
  })();

  async function handleAssign() {
    if (!missingRole || !b.inviteToken) return;
    const url = buildRoleInviteUrl(b.inviteToken, missingRole);
    const message =
      missingRole === "partner"
        ? `Pull up — I just opened a FineFeud Arena ("${b.title}") and need a worthy cook to face me. ${url}`
        : missingRole === "judge_a"
          ? `I'm in a FineFeud Arena ("${b.title}") and I need YOU as MY judge for Team A. One tap, you protect our side. ${url}`
          : `I'm in a FineFeud Arena ("${b.title}") and I need YOU as MY judge for Team B. Fair-play, no bias — one tap. ${url}`;
    const label = inviteRoleLabel(missingRole);
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: `Join my Arena as ${label}`, text: message, url });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        toast({
          title: `${label} invite copied`,
          description: "Pre-written message + link is on your clipboard — paste it anywhere.",
        });
        return;
      }
    } catch {
      return;
    }
    toast({ title: "Copy this link", description: url });
  }

  const primaryAsShare = !!missingRole;

  return (
    <Card
      data-testid={`battle-row-${b.id}`}
      className="overflow-hidden hover:recipe-shadow-lg transition-shadow"
    >
      <div className="flex flex-col sm:flex-row gap-4 p-4">
        <Link href={b.primaryHref} className="shrink-0">
          <div className="relative w-full sm:w-32 h-32 rounded-xl overflow-hidden bg-muted">
            {b.coverImage ? (
              <img src={b.coverImage} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-secondary to-muted">
                <ChefHat className="w-10 h-10 text-primary/40" />
              </div>
            )}
            {b.visibility === "private" && (
              <div className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-foreground/85 text-background font-eyebrow text-[9px]">
                <Lock className="w-2.5 h-2.5" /> Private
              </div>
            )}
          </div>
        </Link>

        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={`${meta.tone} border-0 font-eyebrow text-[10px]`}>
              <Icon className="w-3 h-3 mr-1" /> {meta.label}
            </Badge>
            <Badge className={`${phaseTone(b.phase)} border-0 font-eyebrow text-[10px]`}>
              {phaseLabel(b.phase)}
            </Badge>
            {b.sponsorName && (
              <Badge variant="outline" className="font-eyebrow text-[10px]">
                <Sparkles className="w-3 h-3 mr-1" /> {b.sponsorName}
              </Badge>
            )}
          </div>
          <Link href={b.primaryHref}>
            <h3 className="font-display font-semibold text-lg leading-tight line-clamp-2 hover:text-primary transition-colors">
              {b.title}
            </h3>
          </Link>
          {b.phase === "pending" && (
            <p className="text-xs text-muted-foreground">
              Tri-Role: {[true, b.partnerFilled, b.judgeFilled, b.judgeBFilled].filter(Boolean).length}/4 filled
              {!b.partnerFilled && " · Competitor open"}
              {!b.judgeFilled && " · Judge A open"}
              {!b.judgeBFilled && " · Judge B open"}
            </p>
          )}
        </div>

        <div className="flex sm:flex-col items-stretch gap-2 sm:w-44 sm:justify-center">
          {primaryAsShare ? (
            <Button
              data-testid={`button-${b.primaryLabel.toLowerCase().replace(/\s+/g, "-")}-${b.id}`}
              onClick={handleAssign}
              className="rounded-xl gap-1.5 font-semibold"
            >
              <Share2 className="w-4 h-4" /> {b.primaryLabel}
            </Button>
          ) : (
            <Link href={b.primaryHref} className="block">
              <Button
                data-testid={`button-${b.primaryLabel.toLowerCase().replace(/\s+/g, "-")}-${b.id}`}
                className="w-full rounded-xl gap-1.5 font-semibold"
              >
                {b.primaryLabel} <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          )}
          <Link href={b.primaryHref}>
            <Button variant="outline" size="sm" className="w-full rounded-xl">
              Open arena
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}

function GroupSection({
  title, eyebrow, items,
}: { title: string; eyebrow: string; items: Battle[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-4">
      <div>
        <p className="font-eyebrow text-[11px] text-primary">{eyebrow}</p>
        <h2 className="font-display font-semibold text-2xl tracking-tight">{title}</h2>
      </div>
      <div className="space-y-3">
        {items.map((b) => <BattleRow key={b.id} b={b} />)}
      </div>
    </section>
  );
}

export default function BattlesPage() {
  const { isSignedIn, isLoaded } = useUser();
  const { data: me } = useGetMe();
  const [battles, setBattles] = useState<Battle[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    // /api/me/battles is gated by requireClaimed and embeds founder-only
    // inviteTokens — never request it (and never cache its data) unless
    // the Clerk session is actively signed in.
    if (!isSignedIn) {
      setBattles(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`${basePath}/api/me/battles`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error(String(r.status))))
      .then((d: { battles: Battle[] }) => {
        if (cancelled) return;
        setBattles(d.battles);
        setError(null);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setError(e.message);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, me?.id]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-10 space-y-4">
        <Skeleton className="h-10 w-1/3" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}
      </div>
    );
  }

  if (isSignedIn === false) {
    return (
      <div className="container mx-auto px-4 py-16 text-center max-w-md">
        <Swords className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
        <h1 className="font-display font-semibold text-2xl mb-2">Your battles, in one place</h1>
        <p className="text-muted-foreground mb-6">Sign in to see every Arena you founded, partnered, or judged.</p>
        <Link href="/sign-in"><Button className="rounded-xl">Sign in</Button></Link>
      </div>
    );
  }

  if (error || !battles) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <p className="text-muted-foreground">Couldn&rsquo;t load your battles. Try refreshing.</p>
      </div>
    );
  }

  if (battles.length === 0) {
    return (
      <div className="container mx-auto px-4 py-16 text-center max-w-md">
        <Trophy className="w-12 h-12 mx-auto text-primary/40 mb-4" />
        <h1 className="font-display font-semibold text-2xl mb-2">No battles yet</h1>
        <p className="text-muted-foreground mb-6">
          Paste a food-hack link on the Arena Hub to spin up your first feud.
        </p>
        <Link href="/"><Button className="rounded-xl">Go to Arena Hub</Button></Link>
      </div>
    );
  }

  // Spec §2: prioritize what needs my attention. Pending arenas where I'm
  // founder bubble to the very top (the "Assign Judge / Assign Partner"
  // primary tile is the whole point of the dashboard).
  const needsAction = battles.filter((b) =>
    b.phase === "pending" &&
    ((b.role === "founder" && (!b.partnerFilled || !b.judgeFilled)) ||
      (b.role === "partner" && !b.judgeBFilled)),
  );
  const live = battles.filter((b) =>
    !needsAction.includes(b) && (b.phase === "prep" || b.phase === "voting" || b.phase === "outcome"),
  );
  const recruiting = battles.filter((b) => !needsAction.includes(b) && b.phase === "pending");
  const closed = battles.filter((b) => b.phase === "closed");

  return (
    <div className="container mx-auto px-4 py-10 space-y-10 max-w-4xl">
      <header className="space-y-2">
        <p className="font-eyebrow text-[11px] text-primary inline-flex items-center gap-2">
          <Swords className="w-3 h-3" /> Tri-Role Dashboard
        </p>
        <h1 className="font-display font-semibold text-3xl md:text-4xl tracking-tight">
          My Battles
        </h1>
        <p className="text-muted-foreground">
          Every Arena where you&rsquo;re a Founder, Partner, or Judge — with one primary action per row.
        </p>
      </header>

      <GroupSection title="Needs your action" eyebrow="Assign now" items={needsAction} />
      <GroupSection title="Live" eyebrow="In motion" items={live} />
      <GroupSection title="Recruiting" eyebrow="Awaiting Tri-Role" items={recruiting} />
      <GroupSection title="Past battles" eyebrow="Closed" items={closed} />
    </div>
  );
}
