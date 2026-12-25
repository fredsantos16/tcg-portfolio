/**
 * Comparação aproximada de nomes de cartas lidos por OCR com o catálogo.
 * Puro (sem base de dados) para poder ser testado e usado no servidor.
 */

/**
 * Sufixos de variante do catálogo — «(Alternate Art)», «(Overnumbered)»,
 * «(Metal)»… — que não aparecem impressos na faixa do nome.
 */
const VARIANT_SUFFIX = /\s*\([^)]*\)\s*$/;

export function stripVariantSuffix(name: string): string {
  return name.replace(VARIANT_SUFFIX, "").trim();
}

/** Minúsculas, sem acentos nem pontuação, espaços simples. */
export function normalizeCardName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function countLetters(value: string): number {
  return (value.match(/\p{L}/gu) ?? []).length;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  if (a.length === 0) {
    return b.length;
  }
  if (b.length === 0) {
    return a.length;
  }
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** 1 − distância/len do maior; 1 = iguais, 0 = nada em comum. */
export function similarityRatio(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) {
    return 0;
  }
  return 1 - levenshtein(a, b) / maxLen;
}

/**
 * Nomes mais curtos do que isto (sem espaços) só contam quando são a leitura
 * inteira: palavras como «Bird», «Gold» ou «Buff» são nomes de cartas mas
 * também aparecem na linha de tipo e no texto de regras.
 */
export const MIN_LETTERS_FOR_PARTIAL_MATCH = 6;

/**
 * Semelhança entre o texto OCR (normalizado) e um nome do catálogo
 * (normalizado). Para além da comparação directa, tolera ruído antes/depois do
 * nome comparando com a melhor janela de palavras consecutivas do OCR.
 */
export function nameSimilarity(ocrNormalized: string, catalogNormalized: string): number {
  if (!ocrNormalized || !catalogNormalized) {
    return 0;
  }
  let best = similarityRatio(ocrNormalized, catalogNormalized);

  const ocrWords = ocrNormalized.split(" ");
  const targetWordCount = catalogNormalized.split(" ").length;
  const longEnough =
    catalogNormalized.replace(/ /g, "").length >= MIN_LETTERS_FOR_PARTIAL_MATCH;
  if (longEnough && ocrWords.length > targetWordCount) {
    for (let size = targetWordCount; size <= targetWordCount + 1; size++) {
      for (let start = 0; start + size <= ocrWords.length; start++) {
        const window = ocrWords.slice(start, start + size).join(" ");
        // Pequena penalização: houve texto extra à volta.
        const score = similarityRatio(window, catalogNormalized) * 0.97;
        if (score > best) {
          best = score;
        }
      }
    }
  }
  return best;
}
