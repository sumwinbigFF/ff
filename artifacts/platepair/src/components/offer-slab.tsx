import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListOffers,
  useCreateOffer,
  useDeleteOffer,
  useUpdateOffer,
  getListOffersQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useClaimGate } from "@/components/claim-gate";
import { ExternalLink, Trash2, Sparkles, Plus, Lock, Tag, Pencil } from "lucide-react";

// PDF#3 §4 — "Offer Slab" CMS. Renders the public list of offers for a
// given Architect (used both on their dashboard and on every Arena they
// founded). When `editable` is true, mounts a quick form for the owner to
// add new entries and a delete button on each row. Master Architect gating
// is enforced server-side; the form just hides for non-owners to avoid a
// dead surface.
export function OfferSlab({
  architectUserId,
  editable,
}: {
  architectUserId: string;
  editable: boolean;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const requireClaim = useClaimGate();
  const { data: offers = [], isLoading } = useListOffers(architectUserId);
  const createMut = useCreateOffer({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListOffersQueryKey(architectUserId) });
      },
    },
  });
  const deleteMut = useDeleteOffer({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListOffersQueryKey(architectUserId) });
      },
    },
  });
  // CTA Audit Pass 1: PATCH /offers/:id was previously orphaned — exposed
  // server-side but with no matching button. Surfaced here as the per-row
  // pencil edit, reusing the create form by switching it into edit mode.
  const updateMut = useUpdateOffer({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListOffersQueryKey(architectUserId) });
      },
    },
  });

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceLabel, setPriceLabel] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [kind, setKind] = useState<"digital" | "session">("digital");

  function reset() {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setPriceLabel("");
    setActionUrl("");
    setKind("digital");
  }

  function startEdit(o: (typeof offers)[number]) {
    setEditingId(o.id);
    setTitle(o.title);
    setDescription(o.description ?? "");
    setPriceLabel(o.priceLabel ?? "");
    setActionUrl(o.actionUrl);
    setKind(o.kind === "session" ? "session" : "digital");
    setOpen(true);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !actionUrl.trim()) {
      toast({ title: "Add a title and a link", variant: "destructive" });
      return;
    }
    requireClaim(async () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        priceLabel: priceLabel.trim() || undefined,
        actionUrl: actionUrl.trim(),
        kind,
      };
      try {
        if (editingId !== null) {
          await updateMut.mutateAsync({ id: editingId, data: payload });
          toast({ title: "Offer updated" });
        } else {
          await createMut.mutateAsync({ data: payload });
          toast({ title: "Offer added", description: "It's live on every Arena you've founded." });
        }
        reset();
        setOpen(false);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Could not save offer";
        toast({
          title: editingId !== null ? "Couldn't update offer" : "Couldn't add offer",
          description: msg,
          variant: "destructive",
        });
      }
    });
  }

  if (isLoading) {
    return <div className="text-sm text-muted-foreground">Loading offers…</div>;
  }

  if (!editable && offers.length === 0) {
    // Don't render the slab section at all on public pages with no offers.
    return null;
  }

  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 space-y-4"
      data-testid="offer-slab"
    >
      <header className="flex items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="font-display text-lg font-semibold inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Hosted Menu
          </h3>
          <p className="text-xs text-muted-foreground">
            {editable
              ? "Sell digital products or paid sessions to your Arena audience."
              : "Pick up something from this Architect."}
          </p>
        </div>
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              if (open) {
                reset();
                setOpen(false);
              } else {
                reset();
                setOpen(true);
              }
            }}
            data-testid="button-toggle-offer-form"
            className="rounded-xl gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add offer
          </Button>
        )}
      </header>

      {editable && open && (
        <form
          onSubmit={submit}
          className="space-y-2 rounded-xl border border-dashed border-foreground/20 p-3 bg-secondary/30"
          data-testid="form-create-offer"
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. 1:1 Knife Skills Session)"
            maxLength={120}
            data-testid="input-offer-title"
          />
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does the buyer get?"
            maxLength={1000}
            className="min-h-[60px]"
            data-testid="input-offer-description"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={priceLabel}
              onChange={(e) => setPriceLabel(e.target.value)}
              placeholder="Price label (e.g. $25)"
              maxLength={40}
              data-testid="input-offer-price"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "digital" | "session")}
              className="rounded-md border border-input bg-background px-3 text-sm"
              data-testid="select-offer-kind"
            >
              <option value="digital">Digital product</option>
              <option value="session">Paid session</option>
            </select>
          </div>
          <Input
            value={actionUrl}
            onChange={(e) => setActionUrl(e.target.value)}
            placeholder="https://… (Stripe link, Calendly, Gumroad, etc.)"
            maxLength={2000}
            type="url"
            data-testid="input-offer-url"
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                reset();
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={createMut.isPending || updateMut.isPending}
              data-testid="button-submit-offer"
            >
              {editingId !== null ? "Save changes" : "Publish"}
            </Button>
          </div>
        </form>
      )}

      {offers.length > 0 ? (
        <ul className="space-y-2" data-testid="list-offers">
          {offers.map((o) => (
            <li
              key={o.id}
              className="rounded-xl border border-border p-3 flex items-start justify-between gap-3 hover:border-primary/40 transition-colors"
              data-testid={`offer-item-${o.id}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="font-semibold text-sm truncate">{o.title}</p>
                  <span className="text-[10px] font-eyebrow px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
                    {o.kind === "session" ? "session" : "digital"}
                  </span>
                </div>
                {o.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-1">
                    {o.description}
                  </p>
                )}
                {o.priceLabel && (
                  <p className="text-xs font-semibold text-primary inline-flex items-center gap-1">
                    <Tag className="w-3 h-3" /> {o.priceLabel}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <a
                  href={o.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  data-testid={`link-offer-${o.id}`}
                >
                  Open <ExternalLink className="w-3 h-3" />
                </a>
                {editable && (
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => startEdit(o)}
                      className="h-6 px-1.5 text-muted-foreground hover:text-primary"
                      data-testid={`button-edit-offer-${o.id}`}
                      aria-label="Edit offer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteMut.mutate({ id: o.id })}
                      className="h-6 px-1.5 text-muted-foreground hover:text-destructive"
                      data-testid={`button-delete-offer-${o.id}`}
                      aria-label="Delete offer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : editable ? (
        <div className="rounded-xl border border-dashed border-foreground/20 p-4 text-sm text-muted-foreground inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5" /> Nothing posted yet — add your first offer above.
        </div>
      ) : null}
    </section>
  );
}
