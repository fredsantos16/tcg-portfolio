import { BACKUP_MAX_JSON_DEPTH } from "@/lib/backup/limits";

const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export class BackupFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupFormatError";
  }
}

/** Recusa JSON demasiado fundo ou com chaves que alteram o protótipo. */
export function assertSafeJson(value: unknown, depth = 0): void {
  if (depth > BACKUP_MAX_JSON_DEPTH) {
    throw new BackupFormatError("O ficheiro é demasiado complexo.");
  }
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertSafeJson(item, depth + 1);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    if (BLOCKED_KEYS.has(key)) {
      throw new BackupFormatError("O ficheiro contém dados inválidos.");
    }
    assertSafeJson((value as Record<string, unknown>)[key], depth + 1);
  }
}

export function parseBackupJson(text: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new BackupFormatError("O ficheiro não é JSON válido.");
  }
  assertSafeJson(parsed);
  return parsed;
}
