/** Jogos suportados. Manter alinhado com `game_slug` em `src/db/schema.ts`. */
export const GAME_SLUGS = ["riftbound"] as const;

export type GameSlug = (typeof GAME_SLUGS)[number];

export const GAME_LABELS: Record<GameSlug, string> = {
  riftbound: "Riftbound",
};

export type GameFilter = "all" | GameSlug;

export function isGameSlug(value: string): value is GameSlug {
  return (GAME_SLUGS as readonly string[]).includes(value);
}

export function gameLabel(game: GameSlug): string {
  return GAME_LABELS[game];
}
