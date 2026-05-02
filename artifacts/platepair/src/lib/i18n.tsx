import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// PDF#4 §6 — minimal i18n. Two locales (en/es) live in-process so the
// nav + category labels + key prompts can switch instantly without a
// network round-trip. Persisted in localStorage so a refresh keeps the
// chosen locale. Adding a third locale is a one-line dictionary append.

export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

type Dict = Record<string, string>;

const EN: Dict = {
  "nav.feed": "Feed",
  "nav.leaderboard": "Leaderboard",
  "nav.winners": "Daily Winners",
  "nav.architect": "Architect",
  "feed.title": "The Feed",
  "feed.tagline": "Scroll the freshest food-hack Arenas. Vote on what's cooking, or grab any link and spin up your own battle.",
  "feed.eyebrow": "Live food hacks",
  "feed.empty": "No live Arenas yet. Be the first — paste a food-hack on the home page.",
  "feed.sort.trending": "Trending",
  "feed.sort.fresh": "Fresh",
  "feed.community_wisdom": "Community Wisdom",
  "feed.trending_flame": "Hot · {n}/hr",
  "category.all": "All categories",
  "category.plant_based": "Plant-Based",
  "category.high_protein": "High-Protein",
  "category.budget_fix": "Budget Fix",
  "category.time_saver": "Time-Saver",
  "category.global_fusion": "Global Fusion",
  "category.dessert_lab": "Dessert Lab",
  "blurbs.title": "Community Wisdom",
  "blurbs.subtitle": "7-word hot-takes — vote your favorites to the top.",
  "blurbs.placeholder": "Up to 7 words…",
  "blurbs.submit": "Add blurb",
  "blurbs.empty": "No blurbs yet — drop the first 7-word hot-take.",
  "blurbs.elite_hint": "Elite vote · 5×",
  "elite.badge": "FineFeud Elite",
  "elite.locked_row": "Top 100 unlocks with FineFeud Elite",
  "elite.upgrade": "Unlock Elite",
  "elite.weekly_used": "Weekly arena used — upgrade for unlimited.",
  "leaderboard.title": "Top Chefs",
  "leaderboard.subtitle": "The cooks who keep showing up — and winning.",
  "home.add_category": "Pick a category",
  "locale.label": "Language",
  "nav.planner": "Planner",
  "planner.title": "Your cook plan",
  "planner.subtitle": "Each link you saved, scheduled to a real day — with weather-aware vibe advice.",
  "planner.empty": "No cooks planned yet. Open any Arena and hit \"Plan this cook\".",
  "planner.tickets": "{n} FineFeud Tickets",
  "planner.ticket_one": "1 FineFeud Ticket",
  "planner.mark_cooked": "Mark cooked",
  "planner.cooked": "Cooked ✓",
  "planner.target": "Target",
  "planner.where": "Where",
  "vibe.plan_cook": "Plan this cook",
  "vibe.popover_title": "Vibe-Check this cook",
  "vibe.date_label": "Target date",
  "vibe.where_label": "City or area",
  "vibe.where_placeholder": "Brooklyn, NY",
  "vibe.submit": "Schedule cook",
  "vibe.update": "Update plan",
  "vibe.report_title": "Your vibe report",
  "vibe.elite_locked": "Vibe+ enhancements unlock with FineFeud Elite.",
  "vibe.unavailable": "Weather data unavailable — your plan is saved anyway.",
  "elite.bagel.title": "Buy me a Bagel",
  "elite.bagel.body": "$5 · 1 month of Vibe+ enhancements (smart substitutions, weather-aware tips).",
  "elite.eclair.title": "Buy me an Eclair",
  "elite.eclair.body": "$10 · Full FineFeud Elite — Vibe+, 5× voting power, Top-100 leaderboards.",
  "elite.cta_soon": "Coming soon",
};

const ES: Dict = {
  "nav.feed": "Feed",
  "nav.leaderboard": "Clasificación",
  "nav.winners": "Ganadores",
  "nav.architect": "Arquitecto",
  "feed.title": "El Feed",
  "feed.tagline": "Recorre las arenas de hacks culinarios más frescas. Vota por lo que se está cocinando, o usa cualquier link y lanza tu propia batalla.",
  "feed.eyebrow": "Hacks culinarios en vivo",
  "feed.empty": "Aún no hay arenas en vivo. Sé el primero — pega un hack culinario en la página principal.",
  "feed.sort.trending": "Tendencia",
  "feed.sort.fresh": "Recientes",
  "feed.community_wisdom": "Sabiduría de la comunidad",
  "feed.trending_flame": "Caliente · {n}/h",
  "category.all": "Todas las categorías",
  "category.plant_based": "Plant-Based",
  "category.high_protein": "Alta Proteína",
  "category.budget_fix": "Ahorro",
  "category.time_saver": "Rápido",
  "category.global_fusion": "Fusión Global",
  "category.dessert_lab": "Lab de Postres",
  "blurbs.title": "Sabiduría de la comunidad",
  "blurbs.subtitle": "Frases de 7 palabras — vota tus favoritas al tope.",
  "blurbs.placeholder": "Hasta 7 palabras…",
  "blurbs.submit": "Añadir",
  "blurbs.empty": "Sin frases aún — sé el primero con tu hot-take de 7 palabras.",
  "blurbs.elite_hint": "Voto Elite · 5×",
  "elite.badge": "FineFeud Elite",
  "elite.locked_row": "El Top 100 se desbloquea con FineFeud Elite",
  "elite.upgrade": "Desbloquear Elite",
  "elite.weekly_used": "Arena semanal usada — actualiza para ilimitadas.",
  "leaderboard.title": "Mejores Chefs",
  "leaderboard.subtitle": "Los cocineros que siguen apareciendo — y ganando.",
  "home.add_category": "Elige una categoría",
  "locale.label": "Idioma",
  "nav.planner": "Planificador",
  "planner.title": "Tu plan de cocina",
  "planner.subtitle": "Cada link guardado, agendado a un día real — con consejos según el clima.",
  "planner.empty": "Aún no hay cocinas planificadas. Abre cualquier arena y pulsa \"Planear esta cocina\".",
  "planner.tickets": "{n} Boletos FineFeud",
  "planner.ticket_one": "1 Boleto FineFeud",
  "planner.mark_cooked": "Marcar como cocinado",
  "planner.cooked": "Cocinado ✓",
  "planner.target": "Día",
  "planner.where": "Lugar",
  "vibe.plan_cook": "Planear esta cocina",
  "vibe.popover_title": "Vibe-Check para esta cocina",
  "vibe.date_label": "Día objetivo",
  "vibe.where_label": "Ciudad o zona",
  "vibe.where_placeholder": "Madrid, ES",
  "vibe.submit": "Agendar cocina",
  "vibe.update": "Actualizar plan",
  "vibe.report_title": "Tu reporte de vibe",
  "vibe.elite_locked": "Las mejoras Vibe+ se desbloquean con FineFeud Elite.",
  "vibe.unavailable": "Datos del clima no disponibles — tu plan se guardó igual.",
  "elite.bagel.title": "Cómprame un Bagel",
  "elite.bagel.body": "$5 · 1 mes de mejoras Vibe+ (sustituciones inteligentes, consejos según el clima).",
  "elite.eclair.title": "Cómprame un Eclair",
  "elite.eclair.body": "$10 · FineFeud Elite completo — Vibe+, voto 5×, tablas Top-100.",
  "elite.cta_soon": "Próximamente",
};

const DICTS: Record<Locale, Dict> = { en: EN, es: ES };

const STORAGE_KEY = "ff_locale";

type Ctx = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<Ctx | null>(null);

function detectInitial(): Locale {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "en" || saved === "es") return saved;
  const nav = window.navigator.language.toLowerCase();
  if (nav.startsWith("es")) return "es";
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitial());

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, locale);
      window.document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((l: Locale) => setLocaleState(l), []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = DICTS[locale];
      // Always fall back to EN — never show the raw key to the user even
      // if a translator misses a string. Worst case the UI is bilingual
      // for a release, never broken.
      const raw = dict[key] ?? EN[key] ?? key;
      if (!vars) return raw;
      return raw.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ""));
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const v = useContext(I18nContext);
  if (!v) throw new Error("useI18n must be used inside I18nProvider");
  return v;
}

export const CATEGORY_KEYS = [
  "plant_based",
  "high_protein",
  "budget_fix",
  "time_saver",
  "global_fusion",
  "dessert_lab",
] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];
