import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { collectionEntries } from "@/db/schema";
import { getHoldingEvents, setCollectionQuantity } from "@/lib/collection-cost-basis";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { pickPrice } from "@/lib/pricing";
import { requireProfileForApi } from "@/lib/require-profile-api";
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

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }
  const profile = profileGate.profile;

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

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }
  const profile = profileGate.profile;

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

  await setCollectionQuantity({
    userId: profile.id,
    printingId,
    finish,
    quantity,
  });

  const { totals, prices } = await upsertTodayPortfolioSnapshot(profile.id);
  const { eurTrend } = pickPrice(prices, printingId, finish);
  const holdingEvents = await getHoldingEvents(profile.id);
  return NextResponse.json({ ok: true, totals, eurTrend, holdingEvents });
}