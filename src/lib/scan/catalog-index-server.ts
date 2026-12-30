import { getDb } from "@/db";
import { printings } from "@/db/schema";
import { buildCatalogIndex, type CatalogIndex } from "@/lib/scan/card-match";

/** O catálogo muda uma vez por dia (sync); 15 min de cache por instância chega. */
const CACHE_TTL_MS = 15 * 60 * 1000;

let cached: { index: CatalogIndex; loadedAt: number } | null = null;
let inflight: Promise<CatalogIndex> | null = null;

const BASE_COLUMNS = {
  id: printings.id,
  name: printings.name,
  riftboundId: printings.riftboundId,
  setCode: printings.setCode,
  imgUrl: printings.imgUrl,
  cardType: printings.cardType,
};

/** Postgres «undefined_column»: a migração das assinaturas ainda não foi aplicada. */
function isUndefinedColumnError(error: unknown): boolean {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === "42703") {
      return true;
    }
  }
  return false;
}

async function loadIndex(): Promise<CatalogIndex> {
  const db = getDb();
  try {
    const rows = await db
      .select({ ...BASE_COLUMNS, artFingerprint: printings.artFingerprint })
      .from(printings);
    return buildCatalogIndex(rows);
  } catch (error) {
    if (!isUndefinedColumnError(error)) {
      throw error;
    }
    console.warn(
      "[scan] printings.art_fingerprint não existe (falta `npm run db:migrate`); reconhecimento só por OCR.",
    );
    return buildCatalogIndex(await db.select(BASE_COLUMNS).from(printings));
  }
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
