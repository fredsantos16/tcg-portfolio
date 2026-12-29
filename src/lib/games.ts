/** Jogos suportados. Manter alinhado com `game_slug` em `src/db/schema.ts`. */
export const GAME_SLUGS = ["riftbound"] as const;

export type GameSlug = (typeof GAME_SLUGS)[number];

export const GAME_LABELS: Record<GameSlug, string> = {
  riftbound: "Riftbound",
};

/** Jogos com marcador de partida. Os restantes aparecem no picker como «em breve». */
export const PLAY_IMPLEMENTED_GAMES = ["riftbound"] as const satisfies readonly GameSlug[];

export function isPlayImplemented(game: GameSlug): boolean {
  return (PLAY_IMPLEMENTED_GAMES as readonly string[]).includes(game);
}

/** Jogos com marcador pronto a jogar. */
export function playablePlayGames(): GameSlug[] {
  return GAME_SLUGS.filter((game) => isPlayImplemented(game));
}

/**
 * Enquanto só houver um jogo jogável, o Play salta o picker.
 * Com dois ou mais, devolve `null` e o ecrã inicial volta a pedir o TCG.
 */
export function solePlayableGame(): GameSlug | null {
  const playable = playablePlayGames();
  return playable.length === 1 ? playable[0] : null;
}

export type GameFilter = "all" | GameSlug;

export function isGameSlug(value: string): value is GameSlug {
  return (GAME_SLUGS as readonly string[]).includes(value);
}

export function gameLabel(game: GameSlug): string {
  return GAME_LABELS[game];
}
