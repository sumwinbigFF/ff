export type Platform = "tiktok" | "instagram" | "youtube" | "facebook" | "other";

const HOST_TO_PLATFORM: Record<string, Platform> = {
  "tiktok.com": "tiktok",
  "www.tiktok.com": "tiktok",
  "vm.tiktok.com": "tiktok",
  "instagram.com": "instagram",
  "www.instagram.com": "instagram",
  "youtube.com": "youtube",
  "www.youtube.com": "youtube",
  "m.youtube.com": "youtube",
  "youtu.be": "youtube",
  // Facebook covers Reels (`/reel/...`), Watch (`/watch/...`), and the
  // generic share redirector (`/share/r/<token>`) that Reels uses on mobile.
  // fb.watch is the short share domain that opens a Reel/Watch video.
  "facebook.com": "facebook",
  "www.facebook.com": "facebook",
  "m.facebook.com": "facebook",
  "web.facebook.com": "facebook",
  "fb.watch": "facebook",
};

export function detectPlatform(url: string): Platform | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    return HOST_TO_PLATFORM[host] ?? null;
  } catch {
    return null;
  }
}

const TITLE_TEMPLATES = [
  "Recreate this hack",
  "$5 Air Fryer Showdown",
  "60-Second Snack Battle",
  "Late-Night Munchies Remix",
  "One-Pan Wonder Challenge",
  "Spicy Comfort Food Faceoff",
  "High-Protein Hack Battle",
  "Budget Bowl Challenge",
  "Viral Bite Recreation",
  "Street-Food Style Plate",
];

const PROMPT_TEMPLATES = [
  "Recreate or improve this hack — show us your version on a plate.",
  "Make it your own. Add a twist, swap an ingredient, level it up.",
  "Cook it. Plate it. Beat the original. Photo only.",
  "Your kitchen, your rules. Recreate the hack and post your plate.",
];

export function generateChallengeTitle(sourceTitle: string | null | undefined, platform: Platform): string {
  if (sourceTitle && sourceTitle.length > 3) {
    const cleaned = sourceTitle.trim().slice(0, 80);
    if (/challenge/i.test(cleaned)) return cleaned;
    return `${cleaned} Challenge`;
  }
  const template = TITLE_TEMPLATES[Math.floor(Math.random() * TITLE_TEMPLATES.length)];
  return template;
}

export function generateChallengePrompt(): string {
  return PROMPT_TEMPLATES[Math.floor(Math.random() * PROMPT_TEMPLATES.length)];
}

export function generateThumbnail(platform: Platform, url: string): string | null {
  if (platform === "youtube") {
    const match = url.match(/(?:v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/);
    if (match) return `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg`;
  }
  return null;
}
