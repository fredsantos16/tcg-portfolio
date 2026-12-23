import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { generateFriendCode } from "@/lib/friend-code-server";

export async function getProfile(userId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  return row ?? null;
}

export async function ensureProfile(userId: string, displayName?: string) {
  const existing = await getProfile(userId);
  if (existing) {
    return existing;
  }

  const db = getDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    const friendCode = generateFriendCode();
    try {
      const [created] = await db
        .insert(profiles)
        .values({
          id: userId,
          displayName: displayName ?? null,
          friendCode,
        })
        .returning();
      return created;
    } catch {
      // friend code collision — retry
    }
  }
  throw new Error("Could not create profile");
}