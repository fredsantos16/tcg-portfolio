import { backupRestoreRequestSchema } from "@/lib/backup/api-schema";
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
import {
  loadRestoreContext,
  planCollectionRestore,
  replaceCollectionFromBackup,
} from "@/lib/backup/restore";
import { backupPreviewHash, parseCollectionBackup } from "@/lib/backup/schema";
import { runDbSafe } from "@/lib/db-errors";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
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
    `restore:${profile.profileId}`,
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
  const parsedBody = backupRestoreRequestSchema.safeParse(body.value);
  if (!parsedBody.success) {
    return backupJson({ error: "Confirma a substituição antes de restaurar." }, 400);
  }

  try {
    const backup = parseCollectionBackup(parsedBody.data.backup);
    if (backupPreviewHash(backup) !== parsedBody.data.previewHash) {
      return backupJson(
        { error: "O ficheiro mudou. Volta a pré-visualizar antes de restaurar." },
        409,
      );
    }

    const loaded = await runDbSafe("backup.restore.plan", () =>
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

    const restored = await runDbSafe("backup.restore.write", () =>
      replaceCollectionFromBackup(profile.profileId, plan),
    );
    if (!restored.ok) {
      const response = databaseUnavailableResponse(restored.failure);
      for (const [key, value] of Object.entries(backupSecurityHeaders())) {
        response.headers.set(key, value);
      }
      return response;
    }

    await runDbSafe("backup.restore.snapshot", () =>
      upsertTodayPortfolioSnapshot(profile.profileId),
    );

    return backupJson({
      ok: true,
      preview: plan.preview,
    });
  } catch (error) {
    return backupFailureResponse(error);
  }
}
