import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  useUpdateMyProfile,
  useSetReadyToFight,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Swords, Eye, X } from "lucide-react";

// Participant Registration §1-3 — Welcome modal that appears the first
// time a freshly-claimed user lands on any page. Captures bio + a few
// food interests, then asks the headline question: are you Ready to Fight
// (active participant) or just Observing (pending)? Either choice
// dismisses the modal — observers can flip the toggle later from the
// dashboard. Skips entirely if the user has already filled in any field.

const SUGGESTED_INTERESTS = [
  "BBQ", "Vegan", "Pasta", "Sushi", "Baking",
  "Spicy", "Brunch", "Tacos", "Desserts", "Healthy",
  "Comfort", "Plant-based",
];

export function OnboardingModal() {
  const { data: me } = useGetMe();
  const qc = useQueryClient();
  const { toast } = useToast();
  const updateProfile = useUpdateMyProfile();
  const setReady = useSetReadyToFight();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    if (!me || dismissed) return;
    if (me.needsOnboarding) setOpen(true);
  }, [me, dismissed]);

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 12),
    );
  }

  function addCustomTag() {
    const t = tagInput.trim();
    if (!t || interests.includes(t)) return;
    setInterests((prev) => [...prev, t].slice(0, 12));
    setTagInput("");
  }

  async function finish(ready: boolean) {
    try {
      await updateProfile.mutateAsync({
        data: {
          bio: bio.trim(),
          // Always send at least one tag so needsOnboarding flips off even if
          // the user picked nothing — a single self-chosen "Foodie" placeholder
          // is preferable to nagging the modal back on the next page load.
          foodInterests: interests.length > 0 ? interests : ["Foodie"],
        },
      });
      await setReady.mutateAsync({ data: { ready } });
      await qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
      setDismissed(true);
      setOpen(false);
      toast({
        title: ready ? "You're in! Ready to Fight." : "Welcome — observing for now.",
        description: ready
          ? "Start your first battle anytime."
          : "Flip 'Ready to Fight' on your dashboard whenever you're ready.",
      });
    } catch {
      toast({
        title: "Couldn't save your profile",
        description: "Please try again.",
        variant: "destructive",
      });
    }
  }

  const busy = updateProfile.isPending || setReady.isPending;

  return (
    <Dialog open={open}>
      <DialogContent
        className="max-w-md sm:rounded-2xl [&>button.absolute]:hidden"
        data-testid="onboarding-modal"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2">
            <Swords className="w-6 h-6 text-primary" />
            Welcome to FineFeud
          </DialogTitle>
          <DialogDescription>
            Tell other cooks a bit about yourself. Takes 30 seconds.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-eyebrow uppercase tracking-wider text-muted-foreground">
              Short bio (optional)
            </label>
            <Textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 280))}
              placeholder="Pasta night every Sunday. Always plating for the camera."
              rows={3}
              className="resize-none text-sm"
              data-testid="onboarding-bio"
            />
            <p className="text-[10px] text-muted-foreground text-right">{bio.length}/280</p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-eyebrow uppercase tracking-wider text-muted-foreground">
              Food interests
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_INTERESTS.map((tag) => {
                const on = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition ${
                      on
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background border-border hover:border-primary/40"
                    }`}
                    data-testid={`interest-${tag}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            {interests.filter((i) => !SUGGESTED_INTERESTS.includes(i)).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {interests
                  .filter((i) => !SUGGESTED_INTERESTS.includes(i))
                  .map((t) => (
                    <Badge
                      key={t}
                      variant="secondary"
                      className="text-[11px] gap-1 pr-1"
                    >
                      {t}
                      <button
                        type="button"
                        onClick={() => toggleInterest(t)}
                        className="hover:text-destructive"
                        aria-label={`Remove ${t}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="Add your own (e.g. Smash burgers)"
                className="h-8 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
                data-testid="onboarding-tag-input"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-8"
                onClick={addCustomTag}
                disabled={!tagInput.trim()}
              >
                Add
              </Button>
            </div>
          </div>

          <div className="border-t border-border/60 pt-4 space-y-2">
            <p className="text-sm font-semibold">How do you want to start?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                onClick={() => finish(true)}
                disabled={busy}
                className="h-auto py-3 flex-col gap-1 rounded-xl"
                data-testid="onboarding-ready"
              >
                {busy ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Swords className="w-5 h-5" />
                )}
                <span className="font-semibold text-sm">Ready to Fight</span>
                <span className="text-[10px] opacity-80 font-normal">Start or join battles</span>
              </Button>
              <Button
                onClick={() => finish(false)}
                disabled={busy}
                variant="outline"
                className="h-auto py-3 flex-col gap-1 rounded-xl"
                data-testid="onboarding-observe"
              >
                <Eye className="w-5 h-5" />
                <span className="font-semibold text-sm">Just observing</span>
                <span className="text-[10px] opacity-80 font-normal">Browse + vote only</span>
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground text-center pt-1">
              You can switch any time from your dashboard.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
