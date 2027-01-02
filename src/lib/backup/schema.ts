import { createHash } from "node:crypto";
import { z } from "zod";
import {
  BACKUP_FORMAT,
  BACKUP_ID_MAX_CHARS,
  BACKUP_MAX_COLLECTION_ROWS,
  BACKUP_MAX_HOLDING_EVENTS,
  BACKUP_MAX_WISHLIST_ROWS,
  BACKUP_NAME_MAX_CHARS,
  BACKUP_VERSION,
} from "@/lib/backup/limits";
import { BackupFormatError } from "@/lib/backup/safe-json";
import { COLLECTION_QUANTITY_MAX } from "@/lib/collection-filters";
import { WISHLIST_QUANTITY_MAX } from "@/lib/wishlist/match";

const finishSchema = z.enum(["normal", "foil"]);
const holdingKindSchema = z.enum(["baseline", "add", "remove"]);

const cardIdentitySchema = z
  .object({
    riftboundId: z.string().trim().min(1).max(BACKUP_ID_MAX_CHARS),
    oracleId: z.string().uuid().nullable(),
    name: z.string().trim().min(1).max(BACKUP_NAME_MAX_CHARS),
    setCode: z.string().trim().min(1).max(32),
    collectorNumber: z.number().int().min(0).max(100_000).nullable(),
    finish: finishSchema,
  })
  .strict();

const collectionRowSchema = cardIdentitySchema
  .extend({
    quantity: z.number().int().min(1).max(COLLECTION_QUANTITY_MAX),
  })
  .strict();

const holdingEventSchema = cardIdentitySchema
  .extend({
    kind: holdingKindSchema,
    quantity: z.number().int().min(1).max(COLLECTION_QUANTITY_MAX),
    eurTrend: z
      .string()
      .regex(/^\d{1,8}(\.\d{1,4})?$/)
      .nullable(),
    occurredAt: z.string().datetime(),
  })
  .strict();

const wishlistRowSchema = z
  .object({
    oracleId: z.string().trim().min(1).max(BACKUP_ID_MAX_CHARS).nullable(),
    name: z.string().trim().min(1).max(BACKUP_NAME_MAX_CHARS),
    quantity: z.number().int().min(1).max(WISHLIST_QUANTITY_MAX),
  })
  .strict();

export const collectionBackupSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(BACKUP_VERSION),
    exportedAt: z.string().datetime(),
    game: z.literal("riftbound"),
    collection: z.array(collectionRowSchema).max(BACKUP_MAX_COLLECTION_ROWS),
    holdingEvents: z.array(holdingEventSchema).max(BACKUP_MAX_HOLDING_EVENTS),
    wishlist: z.array(wishlistRowSchema).max(BACKUP_MAX_WISHLIST_ROWS),
  })
  .strict();

export type CollectionBackup = z.infer<typeof collectionBackupSchema>;
export type BackupCardIdentity = z.infer<typeof cardIdentitySchema>;
export type BackupCollectionRow = z.infer<typeof collectionRowSchema>;
export type BackupHoldingEvent = z.infer<typeof holdingEventSchema>;
export type BackupWishlistRow = z.infer<typeof wishlistRowSchema>;

export function parseCollectionBackup(input: unknown): CollectionBackup {
  const parsed = collectionBackupSchema.safeParse(input);
  if (!parsed.success) {
    throw new BackupFormatError("Este ficheiro não é uma cópia de segurança da SealedUp.");
  }
  assertUniqueCollectionRows(parsed.data.collection);
  assertHoldingEventTimes(parsed.data.holdingEvents);
  assertHoldingEventsReconcile(parsed.data);
  return parsed.data;
}

export function backupPreviewHash(backup: CollectionBackup): string {
  return createHash("sha256").update(stableStringify(backup)).digest("hex");
}

function assertUniqueCollectionRows(rows: BackupCollectionRow[]): void {
  const seen = new Set<string>();
  for (const row of rows) {
    const key = collectionIdentityKey(row);
    if (seen.has(key)) {
      throw new BackupFormatError("A cópia tem a mesma carta repetida.");
    }
    seen.add(key);
  }
}

function assertHoldingEventTimes(events: BackupHoldingEvent[]): void {
  const earliest = Date.UTC(2000, 0, 1);
  const latest = Date.now() + 24 * 60 * 60 * 1000;
  for (const event of events) {
    const occurred = Date.parse(event.occurredAt);
    if (!Number.isFinite(occurred) || occurred < earliest || occurred > latest) {
      throw new BackupFormatError("O histórico da cópia tem uma data inválida.");
    }
  }
}

function assertHoldingEventsReconcile(backup: CollectionBackup): void {
  if (backup.holdingEvents.length === 0) {
    return;
  }
  const quantities = new Map<string, number>();
  const events = [...backup.holdingEvents].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  );
  for (const event of events) {
    const key = collectionIdentityKey(event);
    const current = quantities.get(key) ?? 0;
    if (event.kind === "remove") {
      if (event.eurTrend !== null) {
        throw new BackupFormatError("O histórico da cópia está inconsistente.");
      }
      if (current < event.quantity) {
        throw new BackupFormatError("O histórico da cópia está inconsistente.");
      }
      quantities.set(key, current - event.quantity);
      continue;
    }
    quantities.set(key, current + event.quantity);
  }

  const expected = new Map(
    backup.collection.map((row) => [collectionIdentityKey(row), row.quantity]),
  );
  const keys = new Set([...quantities.keys(), ...expected.keys()]);
  for (const key of keys) {
    if ((quantities.get(key) ?? 0) !== (expected.get(key) ?? 0)) {
      throw new BackupFormatError("O histórico da cópia não coincide com as quantidades.");
    }
  }
}

export function collectionIdentityKey(row: BackupCardIdentity): string {
  return [
    row.riftboundId,
    row.setCode,
    row.collectorNumber ?? "",
    row.name,
    row.finish,
  ].join("|");
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries
    .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
    .join(",")}}`;
}
