/**
 * Lê uma decklist Riftbound colada (cabeçalhos de secção + linhas `N Nome`).
 * Puro, para testes e para o servidor. Não grava a lista.
 */

export const DECKLIST_MAX_CHARS = 20_000;

export const COUNTED_DECKLIST_SECTIONS = [
  "legend",
  "champion",
  "mainDeck",
  "battlefields",
  "sideboard",
] as const;

export type CountedDecklistSection = (typeof COUNTED_DECKLIST_SECTIONS)[number];

export type ParsedDecklistCard = {
  name: string;
  quantity: number;
};

export type ParsedDecklist = {
  cards: ParsedDecklistCard[];
  unrecognizedLines: string[];
};

type DecklistSection = CountedDecklistSection | "runePool" | "ignored";

const SECTION_ALIASES: Record<string, DecklistSection> = {
  legend: "legend",
  legends: "legend",
  champion: "champion",
  champions: "champion",
  maindeck: "mainDeck",
  "main deck": "mainDeck",
  main: "mainDeck",
  battlefields: "battlefields",
  battlefield: "battlefields",
  sideboard: "sideboard",
  "side board": "sideboard",
  runepool: "runePool",
  "rune pool": "runePool",
  runes: "runePool",
  rune: "runePool",
};

const CARD_LINE = /^(\d+)\s*[xX]?\s+(.+)$/u;

function headerKey(line: string): string {
  return line
    .replace(/[:：]\s*$/u, "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function parseSectionHeader(line: string): DecklistSection | null {
  const key = headerKey(line);
  if (!key) {
    return null;
  }
  return SECTION_ALIASES[key] ?? null;
}

function addQuantity(
  totals: Map<string, ParsedDecklistCard>,
  name: string,
  quantity: number,
) {
  const trimmed = name.trim();
  if (!trimmed || quantity <= 0) {
    return;
  }
  const key = trimmed.toLocaleLowerCase("en");
  const existing = totals.get(key);
  if (existing) {
    existing.quantity += quantity;
    return;
  }
  totals.set(key, { name: trimmed, quantity });
}

/**
 * Soma as quantidades da mesma carta entre Legend, Champion, MainDeck,
 * Battlefields e Sideboard. A Rune Pool é ignorada por completo.
 * Linhas antes do primeiro cabeçalho contam como MainDeck.
 */
export function parseDecklist(text: string): ParsedDecklist {
  const totals = new Map<string, ParsedDecklistCard>();
  const unrecognizedLines: string[] = [];
  let section: DecklistSection = "mainDeck";

  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      continue;
    }

    const header = parseSectionHeader(line);
    if (header) {
      section = header;
      continue;
    }

    if (section === "runePool" || section === "ignored") {
      continue;
    }

    const match = CARD_LINE.exec(line);
    if (!match) {
      unrecognizedLines.push(line);
      continue;
    }

    const quantity = Number(match[1]);
    const name = match[2]?.trim() ?? "";
    if (!Number.isInteger(quantity) || quantity <= 0 || !name) {
      unrecognizedLines.push(line);
      continue;
    }
    addQuantity(totals, name, quantity);
  }

  return {
    cards: [...totals.values()],
    unrecognizedLines,
  };
}
