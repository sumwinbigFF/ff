import { useState } from "react";
import { Link } from "wouter";
import {
  useListOutings,
  useCreateOuting,
  getListOutingsQueryKey,
  useGetMe,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Calendar, MapPin, Users, Video, Plus, Lock, Sparkles,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useClaimGate } from "@/components/claim-gate";

// Outings & Community spec §2 — list + create cooking events. Hosting
// is Pro-only (server enforced). Joining is open to any signed-in cook.
export default function Outings() {
  const { data, isLoading } = useListOutings();
  const { data: me } = useGetMe();
  const [showForm, setShowForm] = useState(false);
  const canHost = !!me?.isElite;

  return (
    <div className="container mx-auto px-4 py-10 max-w-3xl space-y-6">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-eyebrow text-[11px] text-primary">Cook together</p>
          <h1 className="font-display font-semibold text-3xl sm:text-4xl tracking-tight">Outings</h1>
          <p className="text-muted-foreground mt-1 max-w-xl text-sm">
            Live cook-alongs and meet-ups hosted by the FineFeud community. Drop in virtually or in person.
          </p>
        </div>
        {canHost ? (
          <Button onClick={() => setShowForm((s) => !s)} className="gap-1.5 rounded-xl" data-testid="btn-host-outing">
            <Plus className="w-4 h-4" /> Host an outing
          </Button>
        ) : (
          <Link
            href="/architect"
            className="text-xs inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 font-semibold"
            data-testid="outing-host-locked"
          >
            <Lock className="w-3.5 h-3.5" /> Host outings with Pro
          </Link>
        )}
      </header>

      {showForm && canHost && (
        <CreateOutingForm onDone={() => setShowForm(false)} />
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
        </div>
      ) : !data || data.items.length === 0 ? (
        <Card className="p-12 text-center border-dashed" data-testid="outings-empty">
          <Calendar className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-muted-foreground">No outings on the calendar yet. Be the first to host one.</p>
        </Card>
      ) : (
        <ul className="space-y-3" data-testid="outings-list">
          {data.items.map((o) => (
            <li key={o.id}>
              <Link href={`/outings/${o.id}`} className="block group" data-testid={`outing-${o.id}`}>
                <Card className="hover:recipe-shadow transition-all group-hover:border-primary/40">
                  <CardContent className="p-4 flex gap-4 items-start">
                    <div className={cn(
                      "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
                      o.kind === "virtual" ? "bg-blue-500/10 text-blue-600" : "bg-primary/10 text-primary",
                    )}>
                      {o.kind === "virtual" ? <Video className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display font-semibold text-base leading-tight truncate">{o.title}</h3>
                        {o.isAttending && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                            Joined
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> {formatWhen(o.startsAt)}
                        </span>
                        {o.location && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                            <MapPin className="w-3 h-3" /> {o.location}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {o.attendeeCount}
                          {o.capacity ? ` / ${o.capacity}` : ""}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">Hosted by {o.hostDisplayName}</p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function CreateOutingForm({ onDone }: { onDone: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requireClaim = useClaimGate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"virtual" | "in_person">("virtual");
  const [location, setLocation] = useState("");
  const [startsAt, setStartsAt] = useState("");

  const create = useCreateOuting({
    mutation: {
      onSuccess: () => {
        toast({ title: "Outing scheduled", description: "Cooks can now RSVP." });
        queryClient.invalidateQueries({ queryKey: getListOutingsQueryKey() });
        onDone();
      },
      onError: (err: unknown) => {
        const e = err as { response?: { data?: { error?: string } } };
        toast({
          title: e?.response?.data?.error ?? "Could not create outing",
          variant: "destructive",
        });
      },
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !startsAt) {
      toast({ title: "Title and date are required.", variant: "destructive" });
      return;
    }
    requireClaim(() =>
      create.mutate({
        data: {
          title: title.trim(),
          description: description.trim(),
          kind,
          location: kind === "in_person" ? location.trim() || null : null,
          startsAt: new Date(startsAt).toISOString(),
          visibility: "public",
        },
      }),
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-primary/30 bg-card p-4 space-y-3"
      data-testid="create-outing-form"
    >
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-primary" />
        <h2 className="font-display font-semibold">Schedule an outing</h2>
      </div>
      <Input
        placeholder="Outing title (e.g. Sunday Pasta Lab)"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        data-testid="outing-title"
      />
      <Textarea
        placeholder="What's the plan? (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        data-testid="outing-description"
      />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setKind("virtual")}
          data-testid="outing-kind-virtual"
          className={cn(
            "rounded-xl border p-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors",
            kind === "virtual" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40",
          )}
        >
          <Video className="w-3.5 h-3.5" /> Virtual
        </button>
        <button
          type="button"
          onClick={() => setKind("in_person")}
          data-testid="outing-kind-in-person"
          className={cn(
            "rounded-xl border p-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors",
            kind === "in_person" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40",
          )}
        >
          <MapPin className="w-3.5 h-3.5" /> In person
        </button>
      </div>
      {kind === "in_person" && (
        <Input
          placeholder="Location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          data-testid="outing-location"
        />
      )}
      <Input
        type="datetime-local"
        value={startsAt}
        onChange={(e) => setStartsAt(e.target.value)}
        required
        data-testid="outing-startsat"
      />
      <div className="flex gap-2 justify-end">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={create.isPending} data-testid="outing-submit">
          {create.isPending ? "Scheduling…" : "Schedule"}
        </Button>
      </div>
    </form>
  );
}
