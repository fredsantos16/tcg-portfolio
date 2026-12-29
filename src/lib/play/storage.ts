import { normalizeStoredMatch } from "@/lib/play/normalize";
import type { PlayMatchState } from "@/lib/play/types";

const STORAGE_PREFIX = "sealedup.play.riftbound.";

export function playStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function readStoredMatch(userId: string): PlayMatchState | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(playStorageKey(userId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as PlayMatchState;
    if (!parsed || typeof parsed.id !== "string" || !Array.isArray(parsed.games)) {
      return null;
    }
    return normalizeStoredMatch(parsed);
  } catch {
    return null;
  }
}

export function writeStoredMatch(userId: string, match: PlayMatchState | null) {
  if (typeof window === "undefined") {
    return;
  }
  const key = playStorageKey(userId);
  if (!match) {
    window.localStorage.removeItem(key);
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(match));
}
