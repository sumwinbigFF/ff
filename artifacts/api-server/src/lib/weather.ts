import { logger } from "./logger";

// PDF#5 §3/§5 — Open-Meteo is keyless and free; perfect for a no-secret
// weather integration. Two endpoints used:
//   1. Geocoding API — turns a free-text label ("Brooklyn") into lat/lon.
//   2. Forecast API — daily aggregates (temp_max/min, precip_prob, code).
// Both fail-open: on outage we still create the plan, the user just sees
// a "weather unavailable" placeholder rather than a hard error.

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

export type GeocodeResult = {
  lat: number;
  lon: number;
  label: string;
};

export async function geocode(label: string): Promise<GeocodeResult | null> {
  try {
    const url = `${GEOCODE_URL}?name=${encodeURIComponent(label)}&count=1&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: Array<{
      latitude: number; longitude: number; name: string; admin1?: string; country_code?: string;
    }> };
    const top = json.results?.[0];
    if (!top) return null;
    const parts = [top.name, top.admin1, top.country_code].filter(Boolean);
    return { lat: top.latitude, lon: top.longitude, label: parts.join(", ") };
  } catch (err) {
    logger.warn({ err, label }, "geocode failed; continuing without coords");
    return null;
  }
}

export type DailyForecast = {
  date: string;        // YYYY-MM-DD
  tempMaxC: number;
  tempMinC: number;
  precipProb: number;  // 0..100
  weatherCode: number; // WMO code
};

export async function fetchDailyForecast(
  lat: number, lon: number, date: string,
): Promise<DailyForecast | null> {
  try {
    const url = `${FORECAST_URL}?latitude=${lat}&longitude=${lon}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
      `&timezone=auto&start_date=${date}&end_date=${date}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as { daily?: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
      weather_code: number[];
    } };
    const d = json.daily;
    if (!d || !d.time?.length) return null;
    return {
      date: d.time[0],
      tempMaxC: d.temperature_2m_max[0],
      tempMinC: d.temperature_2m_min[0],
      precipProb: d.precipitation_probability_max[0] ?? 0,
      weatherCode: d.weather_code[0],
    };
  } catch (err) {
    logger.warn({ err, lat, lon, date }, "forecast failed; continuing with empty report");
    return null;
  }
}

// WMO weather codes → coarse vibe buckets so the same advice copy works
// for every variant of "rain" without enumerating all 99 codes.
export type Bucket = "clear" | "cloudy" | "rain" | "snow" | "storm" | "fog";
export function bucketFor(code: number): Bucket {
  if (code === 0) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || (code === 85 || code === 86)) return "snow";
  if (code >= 95) return "storm";
  return "cloudy";
}

export type VibeReport = {
  ok: boolean;
  // Always-on (free tier).
  summary: string;          // "72°F, mostly sunny"
  vibeOneLiner: string;     // "Sunny — perfect for a light grill."
  bucket: Bucket | null;
  // Elite-only enhancements (omitted entirely for free).
  eliteAdvice?: string | null;
  alternativeDateAdvice?: string | null;
};

const VIBE_BY_BUCKET: Record<Bucket, string> = {
  clear:  "Sunny — perfect for a light grill or fresh salad.",
  cloudy: "Mild and overcast — solid all-purpose cooking weather.",
  rain:   "Cold rain — cozy braise or one-pan oven dish vibes.",
  snow:   "Snowy — soup, stew, or anything slow-roasted.",
  storm:  "Stormy — stay in, low-stakes pantry meal day.",
  fog:    "Foggy and cool — comfort-food, warm-spice mood.",
};

const ELITE_ADVICE_BY_BUCKET: Record<Bucket, string> = {
  clear:  "Vibe+: swap heavy cream for yogurt — sun makes lighter dishes hit harder.",
  cloudy: "Vibe+: bump aromatics 20% — mild days flatten flavor, lean into the spice rack.",
  rain:   "Vibe+: dried herbs over fresh today — humidity wilts basil before plating.",
  snow:   "Vibe+: shop the pantry first — snow days are not produce-run days.",
  storm:  "Vibe+: pre-prep everything by noon — power flickers are real.",
  fog:    "Vibe+: brown your proteins twice — fog steals Maillard color.",
};

function fahrenheitFrom(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}

export function buildVibeReport(
  forecast: DailyForecast | null,
  isElite: boolean,
): VibeReport {
  if (!forecast) {
    return {
      ok: false,
      summary: "Weather unavailable — plan goes ahead anyway.",
      vibeOneLiner: "Cook on. We'll surface vibe advice once forecast data is back.",
      bucket: null,
      ...(isElite ? { eliteAdvice: null, alternativeDateAdvice: null } : {}),
    };
  }
  const bucket = bucketFor(forecast.weatherCode);
  const summary = `${fahrenheitFrom(forecast.tempMaxC)}°F high · ${forecast.precipProb}% rain chance`;
  const report: VibeReport = {
    ok: true,
    summary,
    vibeOneLiner: VIBE_BY_BUCKET[bucket],
    bucket,
  };
  if (isElite) {
    report.eliteAdvice = ELITE_ADVICE_BY_BUCKET[bucket];
    // PDF#5 §1 — "Vibe Optimization": suggest a better day if today's
    // bucket is a known dish-killer. Hard-coded to "shift +2 days"; the
    // real lookahead would compare a 7-day window — out of scope.
    report.alternativeDateAdvice =
      bucket === "rain" || bucket === "storm"
        ? "Vibe+: rain risk is high — try shifting two days out for a clearer slot."
        : null;
  }
  return report;
}
