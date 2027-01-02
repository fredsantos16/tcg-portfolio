import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { BACKUP_MAX_BYTES } from "@/lib/backup/limits";
import { BackupFormatError, parseBackupJson } from "@/lib/backup/safe-json";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

type RateBucket = {
  count: number;
  resetAt: number;
};

const rateBuckets = new Map<string, RateBucket>();

export function backupSecurityHeaders(): HeadersInit {
  return {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

export function backupJson(
  body: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: backupSecurityHeaders(),
  });
}

export async function requireBackupProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      response: backupJson({ error: API_ERROR_PT.unauthorized }, 401),
    };
  }
  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    for (const [key, value] of Object.entries(backupSecurityHeaders())) {
      profileGate.response.headers.set(key, value);
    }
    return { ok: false as const, response: profileGate.response };
  }
  return { ok: true as const, profileId: profileGate.profile.id };
}

export function assertSameOrigin(request: Request): NextResponse | null {
  const host = request.headers.get("host")?.trim();
  const source = request.headers.get("origin")?.trim() || request.headers.get("referer")?.trim();
  if (!source || !host) {
    return backupJson({ error: "Pedido recusado." }, 403);
  }
  let sourceUrl: URL;
  try {
    sourceUrl = new URL(source);
  } catch {
    return backupJson({ error: "Pedido recusado." }, 403);
  }
  if (sourceUrl.protocol !== "http:" && sourceUrl.protocol !== "https:") {
    return backupJson({ error: "Pedido recusado." }, 403);
  }
  if (sourceUrl.host !== host) {
    return backupJson({ error: "Pedido recusado." }, 403);
  }
  return null;
}

export function consumeBackupRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): NextResponse | null {
  const now = Date.now();
  if (rateBuckets.size > 5_000) {
    for (const [bucketKey, bucket] of rateBuckets) {
      if (bucket.resetAt <= now) {
        rateBuckets.delete(bucketKey);
      }
    }
  }
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (current.count >= limit) {
    return backupJson({ error: "Demasiados pedidos. Espera um pouco e tenta outra vez." }, 429);
  }
  current.count += 1;
  return null;
}

export async function readBackupRequestJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return {
      ok: false,
      response: backupJson({ error: API_ERROR_PT.invalidRequest }, 415),
    };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > BACKUP_MAX_BYTES) {
    return {
      ok: false,
      response: backupJson({ error: "O ficheiro é demasiado grande." }, 413),
    };
  }
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > BACKUP_MAX_BYTES) {
    return {
      ok: false,
      response: backupJson({ error: "O ficheiro é demasiado grande." }, 413),
    };
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return { ok: true, value: parseBackupJson(text) };
  } catch (error) {
    const message =
      error instanceof BackupFormatError
        ? error.message
        : API_ERROR_PT.invalidJson;
    return { ok: false, response: backupJson({ error: message }, 400) };
  }
}

export function backupFailureResponse(error: unknown): NextResponse {
  if (error instanceof BackupFormatError) {
    return backupJson({ error: error.message }, 400);
  }
  const response = databaseUnavailableResponse({
    reason: "unknown",
    logMessage: "backup request failed",
    userHint: "Não foi possível concluir a cópia de segurança.",
  });
  for (const [key, value] of Object.entries(backupSecurityHeaders())) {
    response.headers.set(key, value);
  }
  return response;
}
