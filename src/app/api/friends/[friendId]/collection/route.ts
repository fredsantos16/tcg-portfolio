import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  collectionEntries,
  friendships,
  printings,
  profiles,
} from "@/db/schema";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";
import { getScanFinishesByPrintingId } from "@/lib/printings/available-finishes";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

type Params = { params: Promise<{ friendId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { friendId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: API_ERROR_PT.unauthorized }, { status: 401 });
  }

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }
  const profile = profileGate.profile;

  const db = getDb();
  const [link] = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.userId, profile.id),
        eq(friendships.friendId, friendId),
        eq(friendships.status, "accepted"),
      ),
    )
    .limit(1);

  if (!link) {
    return NextResponse.json({ error: API_ERROR_PT.notFriends }, { status: 403 });
  }

  const [friendProfile] = await db
    .select({
      id: profiles.id,
      displayName: profiles.displayName,
    })
    .from(profiles)
    .where(eq(profiles.id, friendId))
    .limit(1);

  if (!friendProfile) {
    return NextResponse.json({ error: API_ERROR_PT.friendNotFound }, { status: 404 });
  }

  const friend = {
    ...friendProfile,
    nickname: link.nickname,
  };

  const holdings = await db
    .select({
      printingId: collectionEntries.printingId,
      oracleId: printings.oracleId,
      game: printings.game,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
      name: printings.name,
      setCode: printings.setCode,
      setName: printings.setName,
      imgUrl: printings.imgUrl,
      cardType: printings.cardType,
      collectorNumber: printings.collectorNumber,
      riftboundId: printings.riftboundId,
      rarity: printings.rarity,
    })
    .from(collectionEntries)
    .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
    .where(eq(collectionEntries.userId, friendId));

  const printingIds = holdings.map((h) => h.printingId);
  const prices = await getLatestPricesForPrintings(printingIds);
  const finishes = await getScanFinishesByPrintingId(db, printingIds);

  let totalTrend = 0;
  const entries = holdings.map((row) => {
    const price = pickPrice(prices, row.printingId, row.finish);
    if (price.eurTrend != null) {
      totalTrend += price.eurTrend * row.quantity;
    }
    return {
      ...row,
      eurTrend: price.eurTrend,
      availableFinishes: finishes[row.printingId] ?? [row.finish],
    };
  });

  return NextResponse.json({
    friend,
    entries,
    totalEurTrend: Math.round(totalTrend * 100) / 100,
  });
}
