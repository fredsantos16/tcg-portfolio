import { z } from "zod";
import { BACKUP_CONFIRM_PHRASE } from "@/lib/backup/limits";

export const backupPreviewRequestSchema = z
  .object({
    backup: z.unknown(),
  })
  .strict();

export const backupRestoreRequestSchema = z
  .object({
    backup: z.unknown(),
    confirmReplace: z.literal(true),
    confirmPhrase: z.literal(BACKUP_CONFIRM_PHRASE),
    previewHash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export const backupExportRequestSchema = z.object({}).strict();
