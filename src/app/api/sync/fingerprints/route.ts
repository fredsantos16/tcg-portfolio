import { NextResponse } from "next/server";
import { refreshArtFingerprints } from "@/lib/sync/art-fingerprints";
import { rejectUnauthorizedSync } from "@/lib/sync/sync-auth";

/** Limite da Vercel (plano Hobby) para uma função. */
export const maxDuration = 60;

/**
 * Prazo do cálculo: os downloads em curso são cancelados aqui, e sobra margem
 * para gravar o lote, contar o que falta e responder dentro do `maxDuration`.
 */
const TIME_BUDGET_MS = 40_000;
const BATCH_LIMIT = 150;

/**
 * Calcula um lote de assinaturas da arte em falta. O workflow diário chama-a
 * até `remaining` chegar a 0.
 */
export async function POST(request: Request) {
  const rejected = rejectUnauthorizedSync(request);
  if (rejected) {
    return rejected;
  }

  try {
    const result = await refreshArtFingerprints({
      limit: BATCH_LIMIT,
      timeBudgetMs: TIME_BUDGET_MS,
    });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Fingerprint refresh failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
