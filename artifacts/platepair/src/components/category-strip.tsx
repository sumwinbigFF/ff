import { CATEGORY_KEYS, useI18n, type CategoryKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// PDF#4 §3 — universal Category strip. Horizontally scrollable so we
// never break the page layout when a future taxonomy is added. Single
// source of truth for the chip list — every page (Feed, Leaderboard,
// future surfaces) uses this component to stay in lock-step.
export function CategoryStrip({
  value,
  onChange,
}: {
  value: CategoryKey | null;
  onChange: (v: CategoryKey | null) => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide"
      data-testid="category-strip"
    >
      <button
        type="button"
        onClick={() => onChange(null)}
        data-testid="category-chip-all"
        className={cn(
          "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors",
          value === null
            ? "bg-primary text-primary-foreground border-primary"
            : "bg-card text-foreground border-border hover:border-primary/40",
        )}
      >
        {t("category.all")}
      </button>
      {CATEGORY_KEYS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          data-testid={`category-chip-${c}`}
          className={cn(
            "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors",
            value === c
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-foreground border-border hover:border-primary/40",
          )}
        >
          {t(`category.${c}`)}
        </button>
      ))}
    </div>
  );
}
