import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Autoriza as rotas de sync (`Authorization: Bearer <SYNC_SECRET>` ou
 * `x-sync-secret`). Devolve a resposta de erro, ou `null` se estiver tudo bem.
 */
export function rejectUnauthorizedSync(request: Request): NextResponse | null {
  const secret = process.env.SYNC_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Sync is not configured" }, { status: 503 });
  }

  const auth = request.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : request.headers.get("x-sync-secret");

  // Compara resumos de tamanho fixo para não revelar nada pelo tempo de resposta.
  if (!token || !timingSafeEqual(digest(token), digest(secret))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
