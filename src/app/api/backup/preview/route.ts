import { backupPreviewRequestSchema } from "@/lib/backup/api-schema";
import {
  BACKUP_RESTORE_LIMIT,
  BACKUP_RESTORE_WINDOW_MS,
} from "@/lib/backup/limits";
import {
  assertSameOrigin,
  backupFailureResponse,
  backupJson,
  backupSecurityHeaders,
  consumeBackupRateLimit,
  readBackupRequestJson,
  requireBackupProfile,
} from "@/lib/backup/request-guard";
import { loadRestoreContext, planCollectionRestore } from "@/lib/backup/restore";
import { backupPreviewHash, parseCollectionBackup } from "@/lib/backup/schema";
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
    `preview:${profile.profileId}`,
    BACKUP_RESTORE_LIMIT,
    BACKUP_RESTORE_WINDOW_MS,
  );
  if (limited) {
    return limited;
  }

  const body = await readBackupRequestJson(request);
  if (!body.ok) {
    return body.response;
  }
  const parsedBody = backupPreviewRequestSchema.safeParse(body.value);
  if (!parsedBody.success) {
    return backupJson({ error: "Pedido inválido." }, 400);
  }

  try {
    const backup = parseCollectionBackup(parsedBody.data.backup);
    const loaded = await runDbSafe("backup.preview", () =>
      loadRestoreContext(profile.profileId),
    );
    if (!loaded.ok) {
      const response = databaseUnavailableResponse(loaded.failure);
      for (const [key, value] of Object.entries(backupSecurityHeaders())) {
        response.headers.set(key, value);
      }
      return response;
    }
    const plan = planCollectionRestore(
      backup,
      loaded.value.catalog.printings,
      loaded.value.catalog.wishlistCatalog,
      loaded.value.current,
    );
    return backupJson({
      previewHash: backupPreviewHash(backup),
      preview: plan.preview,
    });
  } catch (error) {
    return backupFailureResponse(error);
  }
}
