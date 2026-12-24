import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { printings } from "@/db/schema";
import {
  pickCardNameFromOcr,
  searchQueriesFromOcrName,
} from "@/lib/scan/pick-card-name-from-ocr";

export type PrintingMatch = {
  printingId: string;
  suggestedName: string;
  source: "ocr";
};

type Db = PostgresJsDatabase<typeof schema>;

async function findFirstByQuery(
  db: Db,
  q: string,
): Promise<{ id: string; name: string } | null> {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) {
    return null;
  }
  const [row] = await db
    .select({ id: printings.id, name: printings.name })
    .from(printings)
    .where(sql`${printings.searchText} ILIKE ${`%${needle}%`}`)
    .limit(1);
  return row ?? null;
}

/**
 * Tenta ligar texto OCR (ou nome livre) a uma impressão no catálogo.
 */
export async function matchPrintingFromText(
  db: Db,
  rawText: string,
): Promise<PrintingMatch | null> {
  const cardName = pickCardNameFromOcr(rawText) ?? rawText.trim();
  if (cardName.length < 2) {
    return null;
  }

  const queries = searchQueriesFromOcrName(cardName);
  for (const q of queries) {
    const hit = await findFirstByQuery(db, q);
    if (hit) {
      return {
        printingId: hit.id,
        suggestedName: hit.name,
        source: "ocr",
      };
    }
  }

  const hit = await findFirstByQuery(db, cardName);
  if (hit) {
    return {
      printingId: hit.id,
      suggestedName: hit.name,
      source: "ocr",
    };
  }

  return null;
}