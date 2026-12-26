import { and, asc, count, eq, isNotNull, isNull, lt, ne, notLike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { printings } from "@/db/schema";
import { ART_FINGERPRINT_VERSION, serializeArtFingerprint } from "@/lib/scan/art-fingerprint";
import { referenceArtFingerprint } from "@/lib/scan/art-fingerprint-server";

/** Imagens descarregadas em paralelo (os CDNs do catálogo aguentam bem). */
const CONCURRENCY = 6;
const FETCH_TIMEOUT_MS = 15_000;
/** As imagens oficiais têm < 2 MB; acima disto algo está mal. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Imagens que falharam voltam a ser tentadas passado este tempo. */
const RETRY_FAILED_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_REPORTED_ERRORS = 5;

export type ArtFingerprintRefreshResult = {
  updated: number;
  failed: number;
  /** Impressões que ainda precisam de assinatura (chamar outra vez se > 0). */
  remaining: number;
  errors: string[];
};

/**
 * Impressões cuja assinatura falta ou está desatualizada: nunca calculada,
 * imagem trocada no catálogo, versão antiga do algoritmo, ou falha antiga.
 */
function needsFingerprint(now: Date) {
  return and(
    isNotNull(printings.imgUrl),
    or(
      isNull(printings.artFingerprintSource),
      ne(printings.artFingerprintSource, printings.imgUrl),
      and(
        isNotNull(printings.artFingerprint),
        notLike(printings.artFingerprint, `${ART_FINGERPRINT_VERSION}.%`),
      ),
      and(
        isNull(printings.artFingerprint),
        lt(printings.artFingerprintUpdatedAt, new Date(now.getTime() - RETRY_FAILED_AFTER_MS)),
      ),
    ),
  );
}

async function downloadImage(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES) {
    throw new Error(`imagem demasiado grande (${declared} bytes)`);
  }
  const body = Buffer.from(await response.arrayBuffer());
  if (body.length > MAX_IMAGE_BYTES) {
    throw new Error(`imagem demasiado grande (${body.length} bytes)`);
  }
  return body;
}

/**
 * Calcula as assinaturas da arte em falta (ver `art-fingerprint.ts`), por
 * lotes: processa até `limit` impressões ou até acabar o tempo (`timeBudgetMs`)
 * e diz quantas faltam. Uma falha numa imagem fica registada e não trava as
 * outras.
 */
export async function refreshArtFingerprints(options: {
  limit: number;
  timeBudgetMs: number;
}): Promise<ArtFingerprintRefreshResult> {
  const db = getDb();
  const startedAt = Date.now();
  const deadline = startedAt + options.timeBudgetMs;

  const batch = await db
    .select({ id: printings.id, imgUrl: printings.imgUrl, riftboundId: printings.riftboundId })
    .from(printings)
    .where(needsFingerprint(new Date(startedAt)))
    .orderBy(sql`${printings.artFingerprintUpdatedAt} asc nulls first`, asc(printings.id))
    .limit(options.limit);

  const result: ArtFingerprintRefreshResult = { updated: 0, failed: 0, remaining: 0, errors: [] };
  let next = 0;

  async function worker() {
    while (next < batch.length && Date.now() < deadline) {
      const row = batch[next++];
      const imgUrl = row.imgUrl as string;
      let fingerprint: string | null = null;
      try {
        fingerprint = serializeArtFingerprint(await referenceArtFingerprint(await downloadImage(imgUrl)));
        result.updated += 1;
      } catch (error) {
        result.failed += 1;
        if (result.errors.length < MAX_REPORTED_ERRORS) {
          const message = error instanceof Error ? error.message : String(error);
          result.errors.push(`${row.riftboundId}: ${message}`);
        }
      }
      await db
        .update(printings)
        .set({
          artFingerprint: fingerprint,
          artFingerprintSource: imgUrl,
          artFingerprintUpdatedAt: new Date(),
        })
        .where(eq(printings.id, row.id));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const [{ value }] = await db
    .select({ value: count() })
    .from(printings)
    .where(needsFingerprint(new Date()));
  result.remaining = value;
  return result;
}
