import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, sessionsTable } from "@workspace/db";
import { LoginBody, RegisterBody, GetMeResponse, LoginResponse, RegisterResponse } from "@workspace/api-zod";
import { createSession, getUserFromRequest, SESSION_COOKIE } from "../lib/session";
import { createHash } from "crypto";

const router: IRouter = Router();

function hashPassword(password: string): string {
  return createHash("sha256").update(password + "pairplate_salt").digest("hex");
}

router.get("/auth/me", async (req, res): Promise<void> => {
  const user = await getUserFromRequest(req);
  if (!user) {
    res.json(GetMeResponse.parse({ onboardingComplete: false }));
    return;
  }
  res.json(GetMeResponse.parse({
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    city: user.city,
    skillLevel: user.skillLevel,
    onboardingComplete: user.onboardingComplete,
  }));
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.username, parsed.data.username));
  if (!user || user.passwordHash !== hashPassword(parsed.data.password)) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  const token = await createSession(user.id);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: "lax",
  });

  res.json(LoginResponse.parse({
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    city: user.city,
    skillLevel: user.skillLevel,
    onboardingComplete: user.onboardingComplete,
  }));
});

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, parsed.data.username));
  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  const [user] = await db.insert(usersTable).values({
    username: parsed.data.username,
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    city: parsed.data.city ?? null,
    onboardingComplete: false,
  }).returning();

  const token = await createSession(user.id);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite: "lax",
  });

  res.status(201).json(RegisterResponse.parse({
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    city: user.city,
    skillLevel: user.skillLevel,
    onboardingComplete: user.onboardingComplete,
  }));
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
  }
  res.clearCookie(SESSION_COOKIE);
  res.sendStatus(204);
});

export default router;
