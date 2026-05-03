import { useRoute, Link } from "wouter";
import {
  useGetOuting,
  useJoinOuting,
  useLeaveOuting,
  getGetOutingQueryKey,
  getListOutingsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Calendar, MapPin, Users, Video, ChefHat, ArrowLeft, Check,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useClaimGate } from "@/components/claim-gate";

export default function OutingDetail() {
  const [, params] = useRoute("/outings/:id");
  const id = Number(params?.id);
  const { data, isLoading, isError } = useGetOuting(id);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requireClaim = useClaimGate();

  const join = useJoinOuting({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetOutingQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getListOutingsQueryKey() });
        toast({ title: "You're in.", description: "We'll see you there." });
      },
      onError: (err: unknown) => {
        const e = err as { response?: { data?: { error?: string } } };
        toast({ title: e?.response?.data?.error ?? "Could not RSVP", variant: "destructive" });
      },
    },
  });
  const leave = useLeaveOuting({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetOutingQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getListOutingsQueryKey() });
      },
    },
  });

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-10 max-w-2xl space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-xl text-center">
        <ChefHat className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
        <h1 className="font-display text-2xl font-semibold">Outing not found</h1>
        <Link href="/outings" className="text-primary text-sm font-semibold mt-3 inline-block">
          ← All outings
        </Link>
      </div>
    );
  }

  const isVirtual = data.kind === "virtual";

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl space-y-5">
      <Link
        href="/outings"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
        data-testid="back-to-outings"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> All outings
      </Link>

      <Card className="overflow-hidden border-border" data-testid="outing-detail-card">
        <CardContent className="p-6 space-y-3">
          <div className="flex items-start gap-3">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${isVirtual ? "bg-blue-500/10 text-blue-600" : "bg-primary/10 text-primary"}`}>
              {isVirtual ? <Video className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-eyebrow text-[10px] text-muted-foreground uppercase">
                {isVirtual ? "Virtual outing" : "In-person outing"}
              </p>
              <h1 className="font-display font-bold text-2xl leading-tight">{data.title}</h1>
              <p className="text-xs text-muted-foreground mt-1">
                Hosted by{" "}
                <Link href={`/u/${data.hostUserId}`} className="text-primary font-semibold hover:underline">
                  {data.hostDisplayName}
                </Link>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              {new Date(data.startsAt).toLocaleString(undefined, {
                weekday: "short", month: "short", day: "numeric",
                hour: "numeric", minute: "2-digit",
              })}
            </span>
            {data.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-muted-foreground" /> {data.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-muted-foreground" />
              {data.attendeeCount} going
              {data.capacity ? ` of ${data.capacity}` : ""}
            </span>
          </div>

          {data.description && (
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap pt-2 border-t border-border">
              {data.description}
            </p>
          )}

          <div className="pt-2">
            {data.isAttending ? (
              <Button
                variant="outline"
                onClick={() => leave.mutate({ id })}
                disabled={leave.isPending}
                data-testid="leave-outing"
                className="gap-1.5"
              >
                <Check className="w-4 h-4 text-emerald-600" />
                You're going · Cancel RSVP
              </Button>
            ) : (
              <Button
                onClick={() => requireClaim(() => join.mutate({ id }))}
                disabled={join.isPending}
                data-testid="join-outing"
                className="gap-1.5"
              >
                {join.isPending ? "Joining…" : "RSVP — I'm in"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {data.linkedChallengeId && (
        <Link
          href={`/challenges/${data.linkedChallengeId}`}
          className="block rounded-2xl border border-primary/30 bg-primary/5 p-4 hover:bg-primary/10 transition-colors"
          data-testid="outing-linked-challenge"
        >
          <p className="font-eyebrow text-[10px] text-primary">Linked battle</p>
          <p className="text-sm font-semibold mt-0.5">Open the connected arena →</p>
        </Link>
      )}

      <section className="space-y-2">
        <h2 className="font-display font-semibold text-lg">Cooks attending</h2>
        {data.attendees.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody yet — be the first to RSVP.</p>
        ) : (
          <ul className="space-y-1.5" data-testid="outing-attendees">
            {data.attendees.map((a) => (
              <li key={a.userId}>
                <Link
                  href={`/u/${a.userId}`}
                  className="flex items-center gap-2 p-2 rounded-lg hover:bg-secondary"
                >
                  <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary font-bold text-xs">
                    {a.displayName.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-sm font-medium">{a.displayName}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
