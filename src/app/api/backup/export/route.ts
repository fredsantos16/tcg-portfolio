import { NextResponse } from "next/server";
import { backupExportRequestSchema } from "@/lib/backup/api-schema";
import { buildCollectionBackup } from "@/lib/backup/export";
import {
  BACKUP_EXPORT_LIMIT,
  BACKUP_EXPORT_WINDOW_MS,
} from "@/lib/backup/limits";
import {
  assertSameOrigin,
  backupJson,
  backupSecurityHeaders,
  consumeBackupRateLimit,
  readBackupRequestJson,
  requireBackupProfile,
} from "@/lib/backup/request-guard";
import { runDbSafe } from "@/lib/db-errors";
import { databaseUnavailableResponse } from "@/lib/require-profile-api";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const profile = await requireBackupProfile();
  if (!profile.ok) {
    return profile.response;
  }

  const limited = consumeBackupRateLimit(
    `export:${profile.profileId}`,
    BACKUP_EXPORT_LIMIT,
    BACKUP_EXPORT_WINDOW_MS,
  );
  if (limited) {
    return limited;
  }

  const body = await readBackupRequestJson(request);
  if (!body.ok) {
    return body.response;
  }
  if (!backupExportRequestSchema.safeParse(body.value).success) {
    return backupJson({ error: "Pedido inválido." }, 400);
  }

  const built = await runDbSafe("backup.export", () =>
    buildCollectionBackup(profile.profileId),
  );
  if (!built.ok) {
    const response = databaseUnavailableResponse(built.failure);
    for (const [key, value] of Object.entries(backupSecurityHeaders())) {
      response.headers.set(key, value);
    }
    return response;
  }

  return new NextResponse(JSON.stringify(built.value), {
    status: 200,
    headers: {
      ...backupSecurityHeaders(),
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="sealedup-collection-backup.json"',
    },
  });
}
