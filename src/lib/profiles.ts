import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import type { DbFailure } from "@/lib/db-errors";
import { runDbSafe } from "@/lib/db-errors";
import { generateFriendCode } from "@/lib/friend-code-server";
import { parseDisplayName } from "@/lib/display-name";

export type ProfileRow = typeof profiles.$inferSelect;

export type ProfileLookupResult =
  | { ok: true; profile: ProfileRow | null }
  | { ok: false; failure: DbFailure };

export async function lookupProfile(userId: string): Promise<ProfileLookupResult> {
  const result = await runDbSafe("lookupProfile", async () => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);
    return row ?? null;
  });

  if (!result.ok) {
    return result;
  }
  return { ok: true, profile: result.value };
}

/** @deprecated Prefer lookupProfile in RSC/API paths that must not throw. */
export async function getProfile(userId: string) {
  const lookup = await lookupProfile(userId);
  if (!lookup.ok) {
    throw new Error(lookup.failure.logMessage);
  }
  return lookup.profile;
}

export type EnsureProfileResult =
  | { ok: true; profile: ProfileRow }
  | { ok: false; failure: DbFailure };

export async function ensureProfile(
  userId: string,
  displayName?: string,
): Promise<EnsureProfileResult> {
  const existing = await lookupProfile(userId);
  if (!existing.ok) {
    return existing;
  }
  if (existing.profile) {
    return { ok: true, profile: existing.profile };
  }

  const parsedName = displayName == null ? null : parseDisplayName(displayName);
  const storedName = parsedName?.ok ? parsedName.value : null;

  const created = await runDbSafe("ensureProfile.insert", async () => {
    const db = getDb();
    for (let attempt = 0; attempt < 5; attempt++) {
      const friendCode = generateFriendCode();
      try {
        const [row] = await db
          .insert(profiles)
          .values({
            id: userId,
            displayName: storedName,
            friendCode,
          })
          .returning();
        return row;
      } catch {
        // friend code collision — retry
      }
    }
    throw new Error("Could not create profile");
  });

  if (!created.ok) {
    return created;
  }
  return { ok: true, profile: created.value };
}

export type UpdateDisplayNameResult =
  | { ok: true; profile: ProfileRow }
  | { ok: false; failure: DbFailure };

export async function updateProfileDisplayName(
  userId: string,
  displayName: string,
): Promise<UpdateDisplayNameResult> {
  const updated = await runDbSafe("updateProfileDisplayName", async () => {
    const db = getDb();
    const [row] = await db
      .update(profiles)
      .set({
        displayName,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, userId))
      .returning();
    return row ?? null;
  });

  if (!updated.ok) {
    return updated;
  }
  if (!updated.value) {
    return {
      ok: false,
      failure: {
        reason: "query",
        logMessage: "updateProfileDisplayName: profile missing",
        userHint: "Não foi possível guardar o nome. Tenta de novo.",
      },
    };
  }
  return { ok: true, profile: updated.value };
}