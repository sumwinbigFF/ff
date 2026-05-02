import type { Request, Response, NextFunction } from "express";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

declare global {
  namespace Express {
    interface Request {
      userId: string;
    }
  }
}

const SECRET = process.env.SESSION_SECRET || "ff-dev-secret-change-me";

function sign(value: string): string {
  const sig = createHmac("sha256", SECRET).update(value).digest("base64url");
  return `${value}.${sig}`;
}

function verify(signed: string | undefined): string | null {
  if (!signed || typeof signed !== "string") return null;
  const lastDot = signed.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const value = signed.slice(0, lastDot);
  const sig = signed.slice(lastDot + 1);
  const expected = createHmac("sha256", SECRET).update(value).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  return timingSafeEqual(a, b) ? value : null;
}

const ADJECTIVES = [
  "Sizzling", "Smoky", "Crispy", "Tangy", "Spicy", "Savory", "Buttery",
  "Crunchy", "Velvety", "Zesty", "Glazed", "Charred", "Toasted", "Fiery",
  "Saucy", "Golden", "Bold", "Hungry", "Wild", "Roasted",
];
const NOUNS = [
  "Skillet", "Whisk", "Ladle", "Cleaver", "Spoon", "Fork", "Plate",
  "Burner", "Apron", "Truffle", "Pepper", "Onion", "Garlic", "Chili",
  "Basil", "Mango", "Pickle", "Toast", "Crouton", "Brisket",
];

function generateDisplayName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}${noun}${num}`;
}

const COOKIE_NAME = "ff_uid";
const COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 365;

export async function sessionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  let userId = verify(req.cookies?.[COOKIE_NAME]);

  if (!userId) {
    userId = randomUUID();
    res.cookie(COOKIE_NAME, sign(userId), {
      maxAge: COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }

  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!existing) {
    await db.insert(usersTable).values({
      id: userId,
      displayName: generateDisplayName(),
    }).onConflictDoNothing();
  }

  req.userId = userId;
  next();
}
