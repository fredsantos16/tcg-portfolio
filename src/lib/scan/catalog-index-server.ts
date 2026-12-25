import { getDb } from "@/db";
import { printings } from "@/db/schema";
import { buildCatalogIndex, type CatalogIndex } from "@/lib/scan/card-match";

/** O catálogo muda uma vez por dia (sync); 15 min de cache por instância chega. */
const CACHE_TTL_MS = 15 * 60 * 1000;

let cached: { index: CatalogIndex; loadedAt: number } | null = null;
let inflight: Promise<CatalogIndex> | null = null;

async function loadIndex(): Promise<CatalogIndex> {
  const rows = await getDb()
    .select({
      id: printings.id,
      name: printings.name,
      riftboundId: printings.riftboundId,
      setCode: printings.setCode,
      imgUrl: printings.imgUrl,
    })
    .from(printings);
  return buildCatalogIndex(rows);
}

/** Índice do catálogo em memória (≈1 800 impressões) para o matching do scan. */
export async function getCatalogIndex(): Promise<CatalogIndex> {
  if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
    return cached.index;
  }
  if (!inflight) {
    inflight = loadIndex()
      .then((index) => {
        cached = { index, loadedAt: Date.now() };
        return index;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}
