import { type ArtFingerprint, parseArtFingerprint } from "@/lib/scan/art-fingerprint";
import {
  ART_ACCEPT_DISTANCE,
  type ArtRanking,
  artConfidence,
  isConfidentArtMatch,
  MAX_SUGGESTIONS,
  rankByArt,
} from "@/lib/scan/art-match";
import {
  type ParsedCollectorNumber,
  parseCollectorNumber,
  riftboundIdSuffix,
  toRiftboundId,
} from "@/lib/scan/collector-number";
import {
  countLetters,
  nameSimilarity,
  normalizeCardName,
  similarityRatio,
  stripVariantSuffix,
} from "@/lib/scan/fuzzy-name";

/** Semelhança mínima para aceitar automaticamente um nome lido. */
export const NAME_ACCEPT_THRESHOLD = 0.85;
/** Semelhança mínima para propor um nome (o utilizador confirma). */
export const NAME_SUGGEST_THRESHOLD = 0.7;
/** Diferença mínima para o 2.º nome mais parecido; abaixo disto é ambíguo. */
export const NAME_AMBIGUITY_MARGIN = 0.04;
/** Letras mínimas no texto OCR para tentar comparar nomes. */
export const MIN_NAME_LETTERS = 4;
/** Confiança mínima para aceitar automaticamente pelo número de coleção. */
export const NUMBER_ACCEPT_THRESHOLD = 0.85;
/** Abaixo disto o nome lido contradiz a carta encontrada pelo número. */
const NAME_CONTRADICTION_THRESHOLD = 0.5;

export type CatalogCard = {
  id: string;
  name: string;
  riftboundId: string;
  setCode: string;
  imgUrl: string | null;
  cardType?: string | null;
  /** Assinatura serializada da arte (`printings.art_fingerprint`), se já calculada. */
  artFingerprint?: string | null;
};

export type ScanOcrReading = {
  /** Leituras da faixa do nome (uma por pré-processamento tentado). */
  nameTexts: string[];
  /** Leituras da zona do número de coleção. */
  numberTexts: string[];
  /** A célula parece não ter carta (pouco detalhe na imagem). */
  looksEmpty: boolean;
};

/**
 * - `number`: identificada pelo número de coleção (impressão exacta);
 * - `name`: nome reconhecido com confiança (a impressão pode precisar de revisão);
 * - `image`: reconhecida pela arte, comparada com as imagens do catálogo;
 * - `uncertain`: há uma sugestão, mas o utilizador tem de confirmar;
 * - `none`: há carta mas não foi reconhecida;
 * - `empty`: célula sem carta.
 */
export type CardMatchKind = "number" | "name" | "image" | "uncertain" | "none" | "empty";

export type MatchBasis = "number" | "name" | "image";

export type CardSuggestion = {
  card: CatalogCard;
  /** 0–1. */
  confidence: number;
  basis: MatchBasis;
};

export type CardMatch = {
  kind: CardMatchKind;
  card: CatalogCard | null;
  /** 0–1. */
  confidence: number;
  /** Em que leitura se baseia a sugestão. */
  basis: MatchBasis | null;
  /** Outras impressões com o mesmo nome (para avisar que convém rever). */
  otherPrintings: number;
  /** Outras cartas possíveis (nomes diferentes de `card`), da mais provável para a menos. */
  alternatives: CardSuggestion[];
};

type IndexedName = {
  normalized: string;
  cards: CatalogCard[];
};

export type CatalogIndex = {
  cards: CatalogCard[];
  byRiftboundId: Map<string, CatalogCard>;
  names: IndexedName[];
  setCodes: Set<string>;
  /**
   * Set «dono» de cada total impresso (p.ex. 167 → RAD): as promos reutilizam
   * o número/total do set original (`opp-083-167` ≡ `rad-083-167`).
   */
  homeSetByTotal: Map<string, string>;
  /** Impressões com assinatura da arte (vazio enquanto o sync não as calcular). */
  artCards: { card: CatalogCard; fingerprint: ArtFingerprint; nameKey: string }[];
  /** Preferência entre impressões do mesmo nome (maior = mais provável). */
  preferenceOf: (card: CatalogCard) => number;
};

/** Chave do nome de uma carta, igual em todas as suas impressões. */
export function cardNameKey(card: CatalogCard): string {
  return normalizeCardName(stripVariantSuffix(card.name));
}

const BASE_PRINTING_ID = /^([a-z]+)-(\d{3})-(\d{3})$/;

/** Para cada total, o set com mais impressões base com esse total. */
function computeHomeSets(cards: CatalogCard[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const card of cards) {
    const m = BASE_PRINTING_ID.exec(card.riftboundId.toLowerCase());
    if (!m) {
      continue;
    }
    const bySet = counts.get(m[3]) ?? new Map<string, number>();
    bySet.set(m[1], (bySet.get(m[1]) ?? 0) + 1);
    counts.set(m[3], bySet);
  }
  const home = new Map<string, string>();
  for (const [total, bySet] of counts) {
    const [best] = [...bySet.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    home.set(total, best[0]);
  }
  return home;
}

function isHomePrinting(homeSetByTotal: Map<string, string>, card: CatalogCard): boolean {
  const m = BASE_PRINTING_ID.exec(card.riftboundId.toLowerCase());
  return m !== null && homeSetByTotal.get(m[3]) === m[1];
}

function printingPreference(homeSetByTotal: Map<string, string>, card: CatalogCard): number {
  let score = 0;
  if (stripVariantSuffix(card.name) === card.name) {
    score += 4;
  }
  if (BASE_PRINTING_ID.test(card.riftboundId.toLowerCase())) {
    score += 2;
  }
  if (isHomePrinting(homeSetByTotal, card)) {
    score += 1;
  }
  return score;
}

export function buildCatalogIndex(cards: CatalogCard[]): CatalogIndex {
  const byRiftboundId = new Map<string, CatalogCard>();
  const byName = new Map<string, CatalogCard[]>();
  const setCodes = new Set<string>();

  const artCards: CatalogIndex["artCards"] = [];
  const homeSetByTotal = computeHomeSets(cards);

  for (const card of cards) {
    // Variantes como «(Metal)» partilham o id de coleção com a carta normal:
    // o número lido aponta para a impressão preferida.
    const id = card.riftboundId.toLowerCase();
    const current = byRiftboundId.get(id);
    if (!current || printingPreference(homeSetByTotal, card) > printingPreference(homeSetByTotal, current)) {
      byRiftboundId.set(id, card);
    }
    setCodes.add(card.setCode.toUpperCase());
    const normalized = cardNameKey(card);
    if (!normalized) {
      continue;
    }
    const list = byName.get(normalized) ?? [];
    list.push(card);
    byName.set(normalized, list);
    const fingerprint = card.artFingerprint ? parseArtFingerprint(card.artFingerprint) : null;
    if (fingerprint) {
      artCards.push({ card, fingerprint, nameKey: normalized });
    }
  }

  const names: IndexedName[] = [...byName.entries()].map(([normalized, list]) => ({
    normalized,
    cards: [...list].sort(
      (a, b) =>
        printingPreference(homeSetByTotal, b) - printingPreference(homeSetByTotal, a) ||
        a.riftboundId.localeCompare(b.riftboundId),
    ),
  }));

  return {
    cards,
    byRiftboundId,
    names,
    setCodes,
    homeSetByTotal,
    artCards,
    preferenceOf: (card) => printingPreference(homeSetByTotal, card),
  };
}

const NONE: CardMatch = {
  kind: "none",
  card: null,
  confidence: 0,
  basis: null,
  otherPrintings: 0,
  alternatives: [],
};

type NameResult = {
  entry: IndexedName;
  score: number;
  ambiguous: boolean;
};

export function matchByName(index: CatalogIndex, text: string): NameResult | null {
  const normalized = normalizeCardName(text);
  if (countLetters(normalized) < MIN_NAME_LETTERS) {
    return null;
  }
  let best: { entry: IndexedName; score: number } | null = null;
  let secondScore = 0;
  for (const entry of index.names) {
    const score = nameSimilarity(normalized, entry.normalized);
    if (!best || score > best.score) {
      if (best) {
        secondScore = Math.max(secondScore, best.score);
      }
      best = { entry, score };
    } else if (score > secondScore) {
      secondScore = score;
    }
  }
  if (!best || best.score < NAME_SUGGEST_THRESHOLD) {
    return null;
  }
  return {
    entry: best.entry,
    score: best.score,
    ambiguous: best.score - secondScore < NAME_AMBIGUITY_MARGIN,
  };
}

type NumberResult = {
  card: CatalogCard;
  confidence: number;
  candidates: CatalogCard[];
};

export function matchByCollectorNumber(
  index: CatalogIndex,
  parsed: ParsedCollectorNumber,
  nameText: string,
): NumberResult | null {
  const suffix = riftboundIdSuffix(parsed);
  const candidates = index.cards.filter((c) =>
    c.riftboundId.toLowerCase().endsWith(suffix),
  );
  if (candidates.length === 0) {
    return null;
  }

  const normalizedName = normalizeCardName(nameText);
  const nameReadable = countLetters(normalizedName) >= MIN_NAME_LETTERS;
  const nameScore = (card: CatalogCard) =>
    nameReadable
      ? nameSimilarity(normalizedName, normalizeCardName(stripVariantSuffix(card.name)))
      : null;

  let card: CatalogCard;
  let confidence: number;

  const exact =
    parsed.setCode && index.setCodes.has(parsed.setCode)
      ? index.byRiftboundId.get(toRiftboundId(parsed.setCode, parsed))
      : undefined;

  if (exact) {
    card = exact;
    confidence = 0.97;
  } else if (candidates.length === 1) {
    card = candidates[0];
    confidence = 0.92;
  } else {
    // Mesmo número/total em vários sets (p.ex. promos): desempata pelo código
    // de set lido e pelo nome.
    const ranked = candidates
      .map((c) => ({
        card: c,
        score:
          (parsed.setCode ? similarityRatio(parsed.setCode, c.setCode.toUpperCase()) : 0) +
          (nameScore(c) ?? 0),
        home: isHomePrinting(index.homeSetByTotal, c),
      }))
      // Empate (mesma carta no set original e numa promo): fica o set original.
      .sort((a, b) => b.score - a.score || Number(b.home) - Number(a.home));
    card = ranked[0].card;
    confidence = ranked[0].score - (ranked[1]?.score ?? 0) >= 0.2 ? 0.88 : 0.75;
  }

  const agreement = nameScore(card);
  if (agreement !== null) {
    if (agreement >= NAME_SUGGEST_THRESHOLD) {
      confidence = Math.max(confidence, 0.99);
    } else if (agreement < NAME_CONTRADICTION_THRESHOLD) {
      confidence = Math.min(confidence, 0.8);
    }
  }

  return { card, confidence, candidates };
}

function fromNameResult(result: NameResult): CardMatch {
  const card = result.entry.cards[0];
  const accepted = result.score >= NAME_ACCEPT_THRESHOLD && !result.ambiguous;
  return {
    kind: accepted ? "name" : "uncertain",
    card,
    confidence: round2(result.score),
    basis: "name",
    otherPrintings: result.entry.cards.length - 1,
    alternatives: [],
  };
}

/**
 * Decide a carta a partir das leituras OCR da faixa do nome e do número de
 * coleção. O número tem prioridade quando é lido; o nome confirma-o ou,
 * quando o contradiz com força, passa a sugestão a confirmar.
 */
export function resolveCardMatch(index: CatalogIndex, reading: ScanOcrReading): CardMatch {
  const byName = bestNameMatch(index, reading.nameTexts);
  const nameText = byName?.text ?? reading.nameTexts[0] ?? "";

  let parsed: ParsedCollectorNumber | null = null;
  let byNumber: NumberResult | null = null;
  for (const numberText of reading.numberTexts) {
    const candidate = parseCollectorNumber(numberText);
    const result = candidate ? matchByCollectorNumber(index, candidate, nameText) : null;
    if (result && (!byNumber || result.confidence > byNumber.confidence)) {
      parsed = candidate;
      byNumber = result;
    }
  }

  if (byNumber && byNumber.confidence >= NUMBER_ACCEPT_THRESHOLD) {
    return {
      kind: "number",
      card: byNumber.card,
      confidence: round2(byNumber.confidence),
      basis: "number",
      otherPrintings: 0,
      alternatives: [],
    };
  }

  if (byNumber && byName) {
    // Número com dúvidas, mas uma das impressões com esse número tem o nome lido.
    const agreeing = byNumber.candidates.find((c) =>
      byName.entry.cards.some((n) => n.id === c.id),
    );
    if (agreeing) {
      return {
        kind: "number",
        card: agreeing,
        confidence: 0.95,
        basis: "number",
        otherPrintings: 0,
        alternatives: [],
      };
    }
  }

  if (byName && byName.score >= NAME_ACCEPT_THRESHOLD && !byName.ambiguous) {
    const matchInSet = parsed
      ? byName.entry.cards.find((c) =>
          c.riftboundId.toLowerCase().endsWith(`-${parsed.total}`),
        )
      : undefined;
    const result = fromNameResult(byName);
    return matchInSet ? { ...result, card: matchInSet } : result;
  }

  if (byNumber || byName) {
    const numberConfidence = byNumber?.confidence ?? 0;
    const nameConfidence = byName?.score ?? 0;
    if (byNumber && numberConfidence >= nameConfidence) {
      return {
        kind: "uncertain",
        card: byNumber.card,
        confidence: round2(numberConfidence),
        basis: "number",
        otherPrintings: 0,
        alternatives: [],
      };
    }
    if (byName) {
      return { ...fromNameResult(byName), kind: "uncertain" };
    }
  }

  if (reading.looksEmpty) {
    return { ...NONE, kind: "empty" };
  }
  return NONE;
}

function bestNameMatch(
  index: CatalogIndex,
  texts: string[],
): (NameResult & { text: string }) | null {
  let best: (NameResult & { text: string }) | null = null;
  for (const text of texts) {
    const result = matchByName(index, text);
    if (result && (!best || result.score > best.score)) {
      best = { ...result, text };
    }
  }
  return best;
}

/** Aplica os mesmos limiares a nomes vindos de outra fonte (visão). */
export function resolveNameCandidates(index: CatalogIndex, names: string[]): CardMatch {
  const best = bestNameMatch(index, names);
  return best ? fromNameResult(best) : NONE;
}

/**
 * Decide a carta juntando as leituras OCR com a comparação da arte com o
 * catálogo:
 * - número de coleção lido e confirmado pela arte (ou arte sem certeza) → `number`;
 * - arte com certeza (ou arte quase certa e OCR a apontar o mesmo nome) → `image`;
 * - nome lido com certeza e a arte de acordo (ou sem certeza) → `name`, com a
 *   impressão escolhida pela arte;
 * - leituras em desacordo ou sem certeza → `uncertain`, com até
 *   `MAX_SUGGESTIONS` cartas para o utilizador escolher.
 * Sem assinaturas no catálogo (ou sem imagem) fica só o OCR.
 */
export function resolveScanMatch(
  index: CatalogIndex,
  input: { ocr: ScanOcrReading | null; art: ArtFingerprint[] | null },
): CardMatch {
  const fromOcr = input.ocr ? resolveCardMatch(index, input.ocr) : NONE;
  const ranking = input.art ? rankByArt(index, input.art) : null;
  return ranking ? combineWithArt(fromOcr, ranking) : fromOcr;
}

/** Confiança a partir da qual número + nome lidos prevalecem sobre a arte. */
const OCR_CONFIRMED_CONFIDENCE = 0.99;

function combineWithArt(fromOcr: CardMatch, ranking: ArtRanking): CardMatch {
  const confident = isConfidentArtMatch(ranking);
  const artSuggestions: CardSuggestion[] = ranking.candidates.map((candidate, i) => ({
    card: candidate.card,
    confidence: artConfidence(candidate.distance, i === 0 ? ranking.margin : 0),
    basis: "image",
  }));
  const ocrCard = fromOcr.card;
  const ocrKey = ocrCard ? cardNameKey(ocrCard) : null;
  const artBest = ranking.candidates[0];
  const artAgreesWithOcr = artBest !== undefined && ocrKey === artBest.nameKey;
  const ocrAccepted = fromOcr.kind === "number" || fromOcr.kind === "name";
  const ocrSuggestion: CardSuggestion | null =
    ocrCard && fromOcr.basis
      ? { card: ocrCard, confidence: fromOcr.confidence, basis: fromOcr.basis }
      : null;

  if (ocrAccepted && ocrSuggestion) {
    const disagrees = confident && !artAgreesWithOcr;
    if (disagrees && fromOcr.confidence < OCR_CONFIRMED_CONFIDENCE) {
      return uncertainFrom([ocrSuggestion, ...artSuggestions]);
    }
    const ocrCandidate = ranking.candidates.find((candidate) => candidate.nameKey === ocrKey);
    // O nome só diz qual é a carta; a arte escolhe a impressão (Showcase, promo…).
    const card =
      fromOcr.kind === "name" && ocrCandidate ? ocrCandidate.card : ocrSuggestion.card;
    return {
      ...fromOcr,
      card,
      otherPrintings:
        fromOcr.kind === "name" && ocrCandidate
          ? ocrCandidate.sameArt.length - 1
          : fromOcr.otherPrintings,
      alternatives: withoutName(artSuggestions, ocrKey).slice(0, MAX_SUGGESTIONS - 1),
    };
  }

  // Arte perto do limiar mas sem folga: chega se o OCR (com dúvidas) disser o mesmo nome.
  const confirmedByOcr =
    artBest !== undefined && artBest.distance <= ART_ACCEPT_DISTANCE && artAgreesWithOcr;
  if (artBest && (confident || confirmedByOcr)) {
    // Um número lido com dúvidas, mas do mesmo nome, diz qual das impressões é.
    const card = artAgreesWithOcr && fromOcr.basis === "number" && ocrCard ? ocrCard : artBest.card;
    return {
      kind: "image",
      card,
      confidence: artSuggestions[0].confidence,
      basis: "image",
      otherPrintings: card === artBest.card ? artBest.sameArt.length - 1 : 0,
      alternatives: artSuggestions.slice(1, MAX_SUGGESTIONS),
    };
  }

  if (fromOcr.kind === "empty") {
    return fromOcr;
  }
  return uncertainFrom(ocrSuggestion ? [ocrSuggestion, ...artSuggestions] : artSuggestions);
}

function withoutName(suggestions: CardSuggestion[], nameKey: string | null): CardSuggestion[] {
  return suggestions.filter((suggestion) => cardNameKey(suggestion.card) !== nameKey);
}

/** Até `MAX_SUGGESTIONS` cartas diferentes, a mais confiante primeiro. */
function uncertainFrom(suggestions: CardSuggestion[]): CardMatch {
  const distinct: CardSuggestion[] = [];
  for (const suggestion of [...suggestions].sort((a, b) => b.confidence - a.confidence)) {
    const key = cardNameKey(suggestion.card);
    if (!distinct.some((other) => cardNameKey(other.card) === key)) {
      distinct.push(suggestion);
    }
  }
  const [first, ...rest] = distinct.slice(0, MAX_SUGGESTIONS);
  if (!first) {
    return NONE;
  }
  return {
    kind: "uncertain",
    card: first.card,
    confidence: first.confidence,
    basis: first.basis,
    otherPrintings: 0,
    alternatives: rest,
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
