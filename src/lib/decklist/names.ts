import { canonicalPlayCardName } from "@/lib/play/canonical-name";
import { normalizeCardName } from "@/lib/scan/fuzzy-name";

/**
 * Chave de nome para cruzar a decklist com o catálogo.
 *
 * Base: trim e comparação sem maiúsculas. Extra, alinhado com o scan e o Play:
 * - sufixos de variante no fim (`(Metal)`, `(Alternate Art)`, `(Champion)`…)
 *   saem, porque a lista jogável usa o nome sem esses sufixos;
 * - apóstrofos tipográficos e pontuação normalizam-se (`Kai'Sa` = `Kai'Sa`);
 * - espaços internos colapsam.
 */
export function decklistNameKey(name: string): string {
  return normalizeCardName(canonicalPlayCardName(name));
}
