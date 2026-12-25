const NOISE_PATTERNS = [
  /^riftbound\b/i,
  /^tcg\b/i,
  /^©/,
  /^\d+\/\d+$/,
  /^[A-Z]{2,4}\d+$/i,
  /collector/i,
  /^\W+$/,
];

function lineScore(line: string): number {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 80) {
    return -1;
  }
  for (const pattern of NOISE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return -1;
    }
  }
  const letters = (trimmed.match(/\p{L}/gu) ?? []).length;
  const digits = (trimmed.match(/\d/g) ?? []).length;
  if (letters < 2) {
    return -1;
  }
  if (digits > letters) {
    return letters * 0.3;
  }
  return letters + Math.min(trimmed.length, 40) * 0.15;
}

/**
 * Escolhe a linha mais provável de ser o nome da carta a partir do texto OCR.
 */
export function pickCardNameFromOcr(raw: string): string | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return null;
  }

  let best: { line: string; score: number } | null = null;
  for (const line of lines) {
    const score = lineScore(line);
    if (score < 0) {
      continue;
    }
    if (!best || score > best.score) {
      best = { line, score };
    }
  }

  return best?.line ?? null;
}

/** Gera variantes curtas para pesquisa (palavras consecutivas). */
export function searchQueriesFromOcrName(name: string): string[] {
  const normalized = name.replace(/\s+/g, " ").trim();
  if (normalized.length < 2) {
    return [];
  }
  const queries = new Set<string>();
  queries.add(normalized);
  const words = normalized.split(" ").filter((w) => w.length >= 2);
  if (words.length >= 2) {
    queries.add(words.slice(0, 2).join(" "));
    if (words.length >= 3) {
      queries.add(words.slice(0, 3).join(" "));
    }
    queries.add(words[words.length - 1]);
  }
  return [...queries].filter((q) => q.length >= 2);
}