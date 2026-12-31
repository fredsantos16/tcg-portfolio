import { decklistNameKey } from "@/lib/decklist/names";
import { canonicalPlayCardName } from "@/lib/play/canonical-name";

export type WishlistSearchCard = {
  id: string;
  oracleId: string | null;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
  cardType: string | null;
  riftboundId: string | null;
  collectorNumber: number | null;
};

function playableName(name: string): string {
  return canonicalPlayCardName(name) || name.trim();
}

function groupKey(card: WishlistSearchCard): string | null {
  if (card.oracleId) {
    return `oracle:${card.oracleId}`;
  }
  const key = decklistNameKey(playableName(card.name));
  return key ? `name:${key}` : null;
}

/**
 * A Wishlist guarda a carta, não a impressão. Metal, arte alternativa e a
 * base aparecem uma vez, com o nome jogável.
 */
export function groupWishlistSearchHits(
  hits: readonly WishlistSearchCard[],
): WishlistSearchCard[] {
  const groups = new Map<string, WishlistSearchCard[]>();
  const order: string[] = [];

  for (const hit of hits) {
    const key = groupKey(hit);
    if (!key) {
      continue;
    }
    const group = groups.get(key);
    if (group) {
      group.push(hit);
      continue;
    }
    groups.set(key, [hit]);
    order.push(key);
  }

  return order.map((key) => {
    const group = groups.get(key) ?? [];
    const name = playableName(group[0]?.name ?? "");
    const nameKey = decklistNameKey(name);
    const representative =
      group.find((hit) => hit.name.trim() === name) ??
      group.find((hit) => decklistNameKey(hit.name) === nameKey) ??
      group[0];
    return { ...representative, name };
  });
}
