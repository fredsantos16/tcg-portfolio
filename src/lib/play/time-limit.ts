import {
  MAX_TIME_LIMIT_SECONDS,
  MIN_TIME_LIMIT_SECONDS,
} from "@/lib/play/types";

export const ROUND_MINUTES_ERROR =
  "O tempo por ronda é 0 (sem relógio), ou de 5 a 180 minutos.";

const MIN_TIMED_MINUTES = MIN_TIME_LIMIT_SECONDS / 60;
const MAX_TIMED_MINUTES = MAX_TIME_LIMIT_SECONDS / 60;

/** Mantém o campo editável: vazio continua vazio, sem virar 0 a cada tecla. */
export function sanitizeRoundMinutesInput(raw: string): string {
  return raw.replace(/\D+/g, "");
}

export function hasPlayTimer(timeLimitSeconds: number): boolean {
  return timeLimitSeconds > 0;
}

export function parseRoundMinutesInput(
  raw: string,
):
  | { ok: true; minutes: number; timeLimitSeconds: number }
  | { ok: false; error: string } {
  const trimmed = raw.trim();
  // Vazio no Continuar é uma partida sem relógio, igual a 0.
  if (trimmed === "") {
    return { ok: true, minutes: 0, timeLimitSeconds: 0 };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: ROUND_MINUTES_ERROR };
  }
  const minutes = Number(trimmed);
  if (!Number.isInteger(minutes) || minutes < 0) {
    return { ok: false, error: ROUND_MINUTES_ERROR };
  }
  if (minutes === 0) {
    return { ok: true, minutes: 0, timeLimitSeconds: 0 };
  }
  if (minutes < MIN_TIMED_MINUTES || minutes > MAX_TIMED_MINUTES) {
    return { ok: false, error: ROUND_MINUTES_ERROR };
  }
  return { ok: true, minutes, timeLimitSeconds: minutes * 60 };
}
