import type { PlayMatchState } from "@/lib/play/types";

export type PlayLeaveAction = "pause" | "abandon";

/**
 * Pausar mantém a partida neste dispositivo.
 * Abandonar descarta o progresso: não grava no histórico e não deixa a partida em pausa.
 * Partidas já terminadas seguem o fluxo de guardar e não se abandonam por aqui.
 */
export function matchAfterLeaveAction(
  match: PlayMatchState,
  action: PlayLeaveAction,
): PlayMatchState | null {
  if (match.phase === "finished") {
    return match;
  }
  if (action === "abandon") {
    return null;
  }
  return match;
}
