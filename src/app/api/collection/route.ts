import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { collectionEntries } from "@/db/schema";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { pickPrice } from "@/lib/pricing";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

const patchSchema = z.object({
  printingId: z.string().uuid(),
  finish: z.enum(["normal", "foil"]).default("normal"),
  quantity: z.number().int().min(0).max(9999),
});

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Profile missing" }, { status: 403 });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: collectionEntries.id,
      printingId: collectionEntries.printingId,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
    })
    .from(collectionEntries)
    .where(eq(collectionEntries.userId, profile.id));

  return NextResponse.json({ entries: rows });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    return NextResponse.json({ error: "Profile missing" }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { printingId, finish, quantity } = parsed.data;
  const db = getDb();

  if (quantity === 0) {
    await db
      .delete(collectionEntries)
      .where(
        and(
          eq(collectionEntries.userId, profile.id),
          eq(collectionEntries.printingId, printingId),
          eq(collectionEntries.finish, finish),
        ),
      );
  } else {
    await db
      .insert(collectionEntries)
      .values({
        userId: profile.id,
        printingId,
        finish,
        quantity,
      })
      .onConflictDoUpdate({
        target: [
          collectionEntries.userId,
          collectionEntries.printingId,
          collectionEntries.finish,
        ],
        set: { quantity, updatedAt: new Date() },
      });
  }

  const { totals, prices } = await upsertTodayPortfolioSnapshot(profile.id);
  const { eurTrend } = pickPrice(prices, printingId, finish);
  return NextResponse.json({ ok: true, totals, eurTrend });
}