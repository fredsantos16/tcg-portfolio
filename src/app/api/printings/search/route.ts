import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { printings } from "@/db/schema";
import { normalizePrintingSearchQuery } from "@/lib/printings/search-query";
import { printingSearchTextMatches } from "@/lib/printings/search-query-sql";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = (searchParams.get("q") ?? "").trim();
  const q = normalizePrintingSearchQuery(raw);
  const limit = Math.min(Number(searchParams.get("limit") ?? "40"), 80);

  if (raw.length < 2 || q.length < 2) {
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
    .where(printingSearchTextMatches(printings.searchText, q))
    .limit(limit);

  return NextResponse.json({ results });
}
