import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { printings } from "@/db/schema";
import { filterScanCardVersions } from "@/lib/printings/card-versions";
import { createClient } from "@/lib/supabase/server";

const printingColumns = {
  id: printings.id,
  oracleId: printings.oracleId,
  name: printings.name,
  cleanName: printings.cleanName,
  setCode: printings.setCode,
  setName: printings.setName,
  imgUrl: printings.imgUrl,
  cardType: printings.cardType,
  riftboundId: printings.riftboundId,
  collectorNumber: printings.collectorNumber,
  rarity: printings.rarity,
  game: printings.game,
  catalogFinishes: printings.catalogFinishes,
};

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const db = getDb();
  const [current] = await db
    .select(printingColumns)
    .from(printings)
    .where(eq(printings.id, id))
    .limit(1);
  if (!current) {
    return NextResponse.json({ results: [] });
  }

  const siblings = current.oracleId
    ? await db
        .select(printingColumns)
        .from(printings)
        .where(eq(printings.oracleId, current.oracleId))
    : await db
        .select(printingColumns)
        .from(printings)
        .where(eq(printings.cleanName, current.cleanName));

  const results = filterScanCardVersions(current, siblings)
    .map((row) => ({
      id: row.id,
      oracleId: row.oracleId,
      name: row.name,
      setCode: row.setCode,
      setName: row.setName,
      imgUrl: row.imgUrl,
      cardType: row.cardType,
      riftboundId: row.riftboundId,
      collectorNumber: row.collectorNumber,
      rarity: row.rarity,
      game: row.game,
      catalogFinishes: row.catalogFinishes,
    }))
    .sort((a, b) => {
      const setCmp = a.setCode.localeCompare(b.setCode);
      if (setCmp !== 0) {
        return setCmp;
      }
      const numA = a.collectorNumber ?? Number.POSITIVE_INFINITY;
      const numB = b.collectorNumber ?? Number.POSITIVE_INFINITY;
      if (numA !== numB) {
        return numA - numB;
      }
      return (a.riftboundId ?? "").localeCompare(b.riftboundId ?? "");
    });

  return NextResponse.json({ results });
}
