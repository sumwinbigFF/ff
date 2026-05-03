import type { Request, Response, NextFunction } from "express";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { getAuth } from "@clerk/express";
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
const REF_COOKIE_NAME = "ff_ref";
const COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 365;
const REF_COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 60; // 60d attribution window

// PDF#3 §1 + §5: "Generate unique share URLs … include the Architect's
// referral ID … recruitment must be a 1-tap action." Whenever a request
// arrives with `?ref=<architectId>`, pin that architect into a long-lived
// cookie so every later action by this anonymous session is attributed
// back. We only set it when no prior cookie exists (first-touch wins) and
// never if the ref points at the requester themselves.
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

  // Pivot the cookie onto the canonical row whenever the request carries
  // a Clerk session. Two cases:
  //   (a) Clerk user already has a linked row → use it.
  //   (b) Cookie row is claimed by a DIFFERENT Clerk user → rotate to a
  //       fresh anonymous row so the new Clerk identity can claim cleanly.
  let clerkUserId: string | null = null;
  try {
    clerkUserId = getAuth(req)?.userId ?? null;
  } catch {
    /* clerkMiddleware not present on this path */
  }
  if (clerkUserId) {
    const [linked] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.clerkUserId, clerkUserId))
      .limit(1);
    if (linked && linked.id !== userId) {
      userId = linked.id;
      res.cookie(COOKIE_NAME, sign(userId), {
        maxAge: COOKIE_MAX_AGE,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
    } else if (!linked) {
      const [current] = await db
        .select({ clerkUserId: usersTable.clerkUserId })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);
      if (current?.clerkUserId && current.clerkUserId !== clerkUserId) {
        const fresh = randomUUID();
        await db.insert(usersTable).values({
          id: fresh,
          displayName: generateDisplayName(),
        }).onConflictDoNothing();
        userId = fresh;
        res.cookie(COOKIE_NAME, sign(userId), {
          maxAge: COOKIE_MAX_AGE,
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
        });
      }
    }
  }

  req.userId = userId;

  const refQuery = typeof req.query.ref === "string" ? req.query.ref : null;
  if (
    refQuery &&
    refQuery.length <= 200 &&
    refQuery !== userId &&
    !req.cookies?.[REF_COOKIE_NAME]
  ) {
    res.cookie(REF_COOKIE_NAME, refQuery, {
      maxAge: REF_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }

  next();
}

export function getReferralCookie(req: Request): string | null {
  const v = req.cookies?.[REF_COOKIE_NAME];
  return typeof v === "string" && v.length > 0 && v.length <= 200 ? v : null;
}
