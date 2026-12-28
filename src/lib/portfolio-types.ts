import type { GameSlug } from "@/lib/games";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

export type PortfolioHolding = {
  printingId: string;
  game: GameSlug;
  finish: CardFinishOption;
  quantity: number;
  eurTrend: number | null;
  eurLow: number | null;
};
