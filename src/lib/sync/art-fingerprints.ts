import { and, asc, count, isNotNull, isNull, lt, ne, notLike, or, sql } from "drizzle-orm";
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
  /** Imagens interrompidas pelo limite de tempo (ficam para o próximo lote). */
  skipped: number;
  /** Impressões que ainda precisam de assinatura (chamar outra vez se > 0). */
  remaining: number;
  errors: string[];
};

export type FingerprintJob = { id: string; imgUrl: string; riftboundId: string };

/** Resultado de uma imagem: assinatura, ou `null` se a imagem falhou. */
export type FingerprintOutcome = FingerprintJob & { fingerprint: string | null; error?: string };

export type FingerprintBatchResult = {
  /** Imagens tratadas (com assinatura ou falhadas), prontas a gravar. */
  outcomes: FingerprintOutcome[];
  /** Imagens que não chegaram ao fim antes do prazo. */
  skipped: number;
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

async function downloadImage(url: string, signal: AbortSignal): Promise<Buffer> {
  const response = await fetch(url, { signal });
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

async function fingerprintImage(url: string, signal: AbortSignal): Promise<string> {
  return serializeArtFingerprint(await referenceArtFingerprint(await downloadImage(url, signal)));
}

/**
 * Calcula as assinaturas de um lote em paralelo, com um prazo rígido: quando o
 * prazo chega, os downloads em curso são cancelados e essas imagens contam como
 * `skipped` (não como falhas), para a resposta sair sempre a tempo.
 */
export async function computeFingerprintBatch(
  jobs: FingerprintJob[],
  options: {
    deadline: number;
    concurrency?: number;
    fingerprint?: (url: string, signal: AbortSignal) => Promise<string>;
  },
): Promise<FingerprintBatchResult> {
  const fingerprint = options.fingerprint ?? fingerprintImage;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), Math.max(0, options.deadline - Date.now()));
  const outcomes: FingerprintOutcome[] = [];
  let skipped = 0;
  let next = 0;

  async function worker() {
    while (next < jobs.length) {
      if (stop.signal.aborted) {
        skipped += jobs.length - next;
        next = jobs.length;
        return;
      }
      const job = jobs[next++];
      const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]);
      try {
        outcomes.push({ ...job, fingerprint: await raceAbort(fingerprint(job.imgUrl, signal), stop.signal) });
      } catch (error) {
        if (stop.signal.aborted) {
          skipped += 1;
        } else {
          outcomes.push({
            ...job,
            fingerprint: null,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: options.concurrency ?? CONCURRENCY }, worker));
  } finally {
    clearTimeout(timer);
  }
  return { outcomes, skipped };
}

/** Rejeita assim que `signal` dispara, mesmo que `promise` ignore o cancelamento. */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Error("prazo do lote esgotado"));
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** Grava o lote inteiro num só `UPDATE` (uma ida à base de dados, não uma por carta). */
async function saveOutcomes(outcomes: FingerprintOutcome[]): Promise<void> {
  if (outcomes.length === 0) {
    return;
  }
  const values = sql.join(
    outcomes.map((o) => sql`(${o.id}::uuid, ${o.fingerprint}::text, ${o.imgUrl}::text)`),
    sql`, `,
  );
  await getDb().execute(sql`
    update ${printings}
    set art_fingerprint = v.fingerprint,
        art_fingerprint_source = v.source,
        art_fingerprint_updated_at = now()
    from (values ${values}) as v(id, fingerprint, source)
    where ${printings.id} = v.id
  `);
}

/**
 * Calcula as assinaturas da arte em falta (ver `art-fingerprint.ts`), por
 * lotes: processa até `limit` impressões até ao prazo (`timeBudgetMs`), grava
 * tudo de uma vez e diz quantas faltam. Uma falha numa imagem fica registada e
 * não trava as outras.
 */
export async function refreshArtFingerprints(options: {
  limit: number;
  timeBudgetMs: number;
}): Promise<ArtFingerprintRefreshResult> {
  const db = getDb();
  const startedAt = Date.now();

  const rows = await db
    .select({ id: printings.id, imgUrl: printings.imgUrl, riftboundId: printings.riftboundId })
    .from(printings)
    .where(needsFingerprint(new Date(startedAt)))
    .orderBy(sql`${printings.artFingerprintUpdatedAt} asc nulls first`, asc(printings.id))
    .limit(options.limit);
  const jobs = rows.map((row) => ({ ...row, imgUrl: row.imgUrl as string }));

  const { outcomes, skipped } = await computeFingerprintBatch(jobs, {
    deadline: startedAt + options.timeBudgetMs,
  });
  await saveOutcomes(outcomes);

  const failures = outcomes.filter((o) => o.fingerprint === null);
  const [{ value }] = await db
    .select({ value: count() })
    .from(printings)
    .where(needsFingerprint(new Date()));
  return {
    updated: outcomes.length - failures.length,
    failed: failures.length,
    skipped,
    remaining: value,
    errors: failures.slice(0, MAX_REPORTED_ERRORS).map((o) => `${o.riftboundId}: ${o.error}`),
  };
}
