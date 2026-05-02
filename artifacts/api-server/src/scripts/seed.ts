import { randomUUID, randomBytes } from "crypto";
import { sql, eq } from "drizzle-orm";
import {
  db, pool, usersTable, sourceLinksTable, challengesTable,
  submissionsTable, votesTable, userBadgesTable,
} from "@workspace/db";

const ADJ = ["Sizzling", "Smoky", "Crispy", "Tangy", "Spicy", "Savory", "Buttery", "Crunchy", "Velvety", "Zesty", "Glazed", "Charred"];
const NOUN = ["Skillet", "Whisk", "Ladle", "Cleaver", "Spoon", "Plate", "Burner", "Apron", "Truffle", "Pepper", "Onion", "Garlic"];

function name(i: number): string {
  return `${ADJ[i % ADJ.length]}${NOUN[(i * 3) % NOUN.length]}${100 + i}`;
}

const BASE = "/seed";

const SOURCE_LINKS = [
  { url: "https://www.tiktok.com/@chefcom/video/72839", platform: "tiktok", title: "$5 Smashburger Hack" },
  { url: "https://www.instagram.com/reel/Cabc123/", platform: "instagram", title: "Buddha Bowl Glow-Up" },
  { url: "https://www.youtube.com/shorts/dQw4w9WgXcQ", platform: "youtube", title: "Hot Honey Chicken Sando" },
  { url: "https://www.tiktok.com/@noodleguy/video/8473", platform: "tiktok", title: "60-Second Spicy Ramen" },
  { url: "https://www.instagram.com/reel/Cdef456/", platform: "instagram", title: "Crispy Birria Tacos" },
];

// Distribute challenges across all phases of the 144h lifecycle:
//   Prep    : 0–60h   from start
//   Voting  : 60–120h
//   Outcome : 120–144h
//   Closed  : end_at < now
const CHALLENGES: Array<{
  srcIdx: number; title: string; prompt: string;
  startHoursAgo: number; endHoursFromNow: number;
  sponsorName?: string; sponsorUrl?: string; maxSubmissionsPerUser?: number;
  visibility?: "public" | "private";
  founderIdx: number; partnerIdx: number; judgeIdx: number;
}> = [
  // PREP — started 12h ago, 132h left → ~8% in (prep). Tri-Role complete.
  { srcIdx: 0, title: "$5 Smashburger Showdown", prompt: "Recreate the smashburger hack — keep it under $5. Photo of your final plate.", startHoursAgo: 12, endHoursFromNow: 132, founderIdx: 0, partnerIdx: 1, judgeIdx: 2 },
  // VOTING — started 80h ago, 64h left → ~56% in (voting). Sponsored arena.
  { srcIdx: 1, title: "$10 Dinner Challenge", prompt: "Cook a full dinner for two with HelloFresh-style ingredients. Stay under $10.", startHoursAgo: 80, endHoursFromNow: 64, sponsorName: "HelloFresh", sponsorUrl: "https://www.hellofresh.com/", maxSubmissionsPerUser: 1, founderIdx: 3, partnerIdx: 4, judgeIdx: 5 },
  // OUTCOME — started 130h ago, 14h left → ~90% in (outcome)
  { srcIdx: 2, title: "Hot Honey Chicken Faceoff", prompt: "Crispy chicken, hot honey, your twist. Plate it like a magazine cover.", startHoursAgo: 130, endHoursFromNow: 14, founderIdx: 6, partnerIdx: 7, judgeIdx: 0 },
  // PRIVATE — invite-only feud. Hidden from public lists.
  { srcIdx: 3, title: "Kitchen Crew Ramen Cook-Off", prompt: "Friends-only feud — your favorite spicy ramen variant. Bring the heat.", startHoursAgo: 6, endHoursFromNow: 138, visibility: "private", founderIdx: 0, partnerIdx: 1, judgeIdx: 2 },
  // CLOSED
  { srcIdx: 3, title: "60-Second Ramen Remix", prompt: "Spicy ramen, your way. Add one unexpected ingredient.", startHoursAgo: 200, endHoursFromNow: -56, founderIdx: 1, partnerIdx: 2, judgeIdx: 3 },
  { srcIdx: 4, title: "Birria Taco Cheese-Pull Challenge", prompt: "Get the cheese pull, get the consomé. Best plate wins.", startHoursAgo: 220, endHoursFromNow: -76, founderIdx: 2, partnerIdx: 3, judgeIdx: 4 },
];

const SEED_PRIVATE_INVITE_TOKEN = "demo-invite-private-feud-2026";

const SUBMISSION_DATA = [
  { plate: 1, caption: "Double smash, pickled red onion, special sauce. $4.80 total.", cost: 4.80, ingredients: "beef, brioche, cheddar, onion" },
  { plate: 1, caption: "Smash burger but with kewpie aioli. Game changer.", cost: 5.20, ingredients: "beef, bun, kewpie, lettuce" },
  { plate: 2, caption: "Quinoa, roasted carrots, kale, tahini drizzle. High-protein.", cost: 8.50, ingredients: "quinoa, carrots, kale, tahini, high-protein" },
  { plate: 2, caption: "Sweet potato, chickpeas, avocado, lemon. So filling.", cost: 6.00, ingredients: "sweet potato, chickpeas, avocado, high-protein" },
  { plate: 3, caption: "Buttermilk-brined, double-fried, hot honey from scratch.", cost: 9.00, ingredients: "chicken, buttermilk, honey, chili" },
  { plate: 3, caption: "Korean fried chicken twist on the hot honey hack.", cost: 11.50, ingredients: "chicken, gochujang, honey" },
  { plate: 4, caption: "Tonkotsu-style with chili crisp and a 6-min egg.", cost: 7.00, ingredients: "ramen, pork, egg, chili crisp" },
  { plate: 4, caption: "Kimchi ramen with butter and a soft egg.", cost: 5.50, ingredients: "ramen, kimchi, egg, butter" },
  { plate: 5, caption: "Slow-braised birria, melty Oaxaca, fresh consomé.", cost: 14.00, ingredients: "beef, oaxaca, tortilla, chili" },
  { plate: 5, caption: "Birria tacos with a crunchy edge. Cheese pull was unreal.", cost: 12.50, ingredients: "beef, cheese, tortilla" },
];

async function main() {
  console.log("Clearing existing seed data…");
  await db.delete(votesTable);
  await db.delete(submissionsTable);
  await db.delete(challengesTable);
  await db.delete(sourceLinksTable);
  await db.delete(userBadgesTable);
  await db.delete(usersTable);

  console.log("Creating users…");
  const userIds: string[] = [];
  for (let i = 0; i < 8; i++) {
    const id = randomUUID();
    userIds.push(id);
    await db.insert(usersTable).values({
      id,
      displayName: name(i),
      points: Math.floor(Math.random() * 30),
    });
  }

  console.log("Creating source links…");
  const sourceLinkIds: number[] = [];
  for (const sl of SOURCE_LINKS) {
    const [row] = await db.insert(sourceLinksTable).values({
      url: sl.url,
      platform: sl.platform,
      title: sl.title,
      category: "food",
    }).returning();
    sourceLinkIds.push(row.id);
  }

  console.log("Creating challenges…");
  const challengeIds: number[] = [];
  const founderIds = new Set<string>();
  const now = new Date();
  for (const c of CHALLENGES) {
    const startAt = new Date(now.getTime() - c.startHoursAgo * 60 * 60 * 1000);
    const endAt = new Date(now.getTime() + c.endHoursFromNow * 60 * 60 * 1000);
    const status = c.endHoursFromNow > 0 ? "active" : "closed";
    const isPrivate = c.visibility === "private";
    const founderId = userIds[c.founderIdx];
    founderIds.add(founderId);
    const [row] = await db.insert(challengesTable).values({
      sourceLinkId: sourceLinkIds[c.srcIdx],
      title: c.title,
      prompt: c.prompt,
      startAt,
      endAt,
      status,
      visibility: isPrivate ? "private" : "public",
      // Every Arena (public OR private) has an invite token — Founders use
      // it to build role-tagged URLs for Partner/Judge recruitment. Stable
      // token only for the seed private feud so e2e tests are reproducible.
      inviteToken: isPrivate ? SEED_PRIVATE_INVITE_TOKEN : randomBytes(12).toString("base64url"),
      founderId,
      partnerId: userIds[c.partnerIdx],
      judgeId: userIds[c.judgeIdx],
      // Tri-Role pre-completed at startAt so the seed lifecycle phases are
      // unchanged from before the Tri-Role rollout.
      triRoleCompleteAt: startAt,
      sponsorName: c.sponsorName ?? null,
      sponsorUrl: c.sponsorUrl ?? null,
      maxSubmissionsPerUser: c.maxSubmissionsPerUser ?? null,
    }).returning();
    challengeIds.push(row.id);
  }

  console.log("Marking Pro Architects…");
  for (const fid of founderIds) {
    await db.update(usersTable).set({ proArchitect: true }).where(eq(usersTable.id, fid));
  }

  console.log("Creating submissions…");
  const submissionIds: number[] = [];
  for (let i = 0; i < SUBMISSION_DATA.length; i++) {
    const s = SUBMISSION_DATA[i];
    const challengeIdx = Math.floor(i / 2);
    const userId = userIds[i % userIds.length];
    const [row] = await db.insert(submissionsTable).values({
      challengeId: challengeIds[challengeIdx],
      userId,
      mediaUrl: `${BASE}/plate-${s.plate}.png`,
      caption: s.caption,
      cost: String(s.cost),
      ingredients: s.ingredients,
      pointsEarned: 5,
    }).returning();
    submissionIds.push(row.id);
  }

  console.log("Casting votes…");
  for (const subId of submissionIds) {
    const voterCount = 1 + Math.floor(Math.random() * 6);
    const voters = [...userIds].sort(() => Math.random() - 0.5).slice(0, voterCount);
    for (const v of voters) {
      await db.insert(votesTable).values({
        submissionId: subId,
        userId: v,
      });
    }
  }

  console.log("Updating user stats…");
  for (const uid of userIds) {
    const [{ subCount }] = await db
      .select({ subCount: sql<number>`count(*)::int` })
      .from(submissionsTable)
      .where(eq(submissionsTable.userId, uid));

    const [{ voteCount }] = await db
      .select({ voteCount: sql<number>`count(${votesTable.id})::int` })
      .from(submissionsTable)
      .leftJoin(votesTable, eq(votesTable.submissionId, submissionsTable.id))
      .where(eq(submissionsTable.userId, uid));

    const points = (Number(subCount) || 0) * 5 + (Number(voteCount) || 0);

    await db
      .update(usersTable)
      .set({
        points,
        submissionCount: Number(subCount) || 0,
      })
      .where(eq(usersTable.id, uid));
  }

  console.log("Awarding First Plate badges…");
  for (const uid of userIds) {
    const [{ subCount }] = await db
      .select({ subCount: sql<number>`count(*)::int` })
      .from(submissionsTable)
      .where(eq(submissionsTable.userId, uid));
    if (Number(subCount) >= 1) {
      await db.insert(userBadgesTable).values({
        id: randomUUID(),
        userId: uid,
        badgeId: "FIRST_PLATE",
        badgeName: "First Plate",
        badgeDescription: "Submitted your first plate.",
      }).onConflictDoNothing();
    }
  }

  console.log("Done.");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
