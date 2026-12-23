import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { invites } from "@/db/schema";

export async function validateInviteCode(code: string) {
  const normalized = code.trim().toUpperCase();
  const db = getDb();
  const [row] = await db
    .select()
    .from(invites)
    .where(eq(invites.code, normalized))
    .limit(1);

  if (!row) {
    return null;
  }
  if (row.usesCount >= row.maxUses) {
    return null;
  }
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
    return null;
  }
  return row;
}

export async function redeemInvite(inviteId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(invites)
    .where(eq(invites.id, inviteId))
    .limit(1);
  if (!row) {
    return;
  }
  await db
    .update(invites)
    .set({ usesCount: row.usesCount + 1 })
    .where(eq(invites.id, inviteId));
}