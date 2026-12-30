import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { printings } from "@/db/schema";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const limit = Math.min(Number(searchParams.get("limit") ?? "40"), 80);

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const db = getDb();
  const results = await db
    .select({
      id: printings.id,
      oracleId: printings.oracleId,
      name: printings.name,
      setCode: printings.setCode,
      setName: printings.setName,
      imgUrl: printings.imgUrl,
      cardType: printings.cardType,
      riftboundId: printings.riftboundId,
      collectorNumber: printings.collectorNumber,
      rarity: printings.rarity,
      game: printings.game,
      catalogFinishes: printings.catalogFinishes,
    })
    .from(printings)
    .where(sql`${printings.searchText} ILIKE ${`%${q}%`}`)
    .limit(limit);

  return NextResponse.json({ results });
}
