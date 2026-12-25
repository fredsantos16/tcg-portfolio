/**
 * Leitura do número de coleção impresso no canto inferior esquerdo das cartas
 * Riftbound, p.ex. «OGN • 124/298», «OGN • 007a/298», «SFD • 050/221».
 * No catálogo RiftHunt corresponde a `riftboundId` = `ogn-124-298`.
 */

export type ParsedCollectorNumber = {
  /** Código do set lido (maiúsculas), ou null se ilegível. */
  setCode: string | null;
  /** Número com 3 dígitos e sufixo opcional, p.ex. "124", "007a", "299*". */
  number: string;
  /** Total do set com 3 dígitos, p.ex. "298". */
  total: string;
};

const DIGIT_LOOKALIKES: Record<string, string> = {
  O: "0",
  o: "0",
  Q: "0",
  D: "0",
  I: "1",
  l: "1",
  i: "1",
  "|": "1",
  "!": "1",
  Z: "2",
  z: "2",
  S: "5",
  s: "5",
  B: "8",
  G: "6",
  T: "7",
};

const LETTER_LOOKALIKES: Record<string, string> = {
  "0": "O",
  "1": "I",
  "5": "S",
  "8": "B",
  "6": "G",
  "2": "Z",
};

function toDigits(token: string): string {
  return [...token].map((ch) => DIGIT_LOOKALIKES[ch] ?? ch).join("");
}

function toLetters(token: string): string {
  return [...token]
    .map((ch) => LETTER_LOOKALIKES[ch] ?? ch)
    .join("")
    .toUpperCase();
}

/**
 * Extrai «número/total» (e o código do set quando legível) do texto OCR da
 * zona do número de coleção. Devolve null quando não há um padrão plausível.
 */
export function parseCollectorNumber(raw: string): ParsedCollectorNumber | null {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) {
    return null;
  }

  // número (2–3 "dígitos" com sósias, sufixo a/b/* opcional) / total (2–3)
  const numberPattern =
    /([0-9OoQDIl|!ZzSsBGT]{2,3})\s*([abAB*])?\s*[/\\|]\s*([0-9OoQDIl|!ZzSsBGT]{2,3})(?![0-9])/;
  const match = numberPattern.exec(text);
  if (!match) {
    return null;
  }

  const numDigits = toDigits(match[1]);
  const totalDigits = toDigits(match[3]);
  if (!/^\d{2,3}$/.test(numDigits) || !/^\d{2,3}$/.test(totalDigits)) {
    return null;
  }
  const total = Number(totalDigits);
  if (total < 1) {
    return null;
  }

  const suffix = match[2] ? match[2].toLowerCase() : "";
  const number = `${numDigits.padStart(3, "0")}${suffix}`;

  const before = text.slice(0, match.index);
  const setToken = before
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map(toLetters)
    .filter((t) => /^[A-Z]{2,4}$/.test(t))
    .pop();

  return {
    setCode: setToken ?? null,
    number,
    total: totalDigits.padStart(3, "0"),
  };
}

/** `riftboundId` do catálogo para um número lido e um código de set. */
export function toRiftboundId(setCode: string, parsed: ParsedCollectorNumber): string {
  return `${setCode.toLowerCase()}-${parsed.number}-${parsed.total}`;
}

/** `ogn-124-298` → «OGN · 124/298» (como vem impresso na carta). */
export function formatCollectorLabel(riftboundId: string): string {
  const parts = riftboundId.split("-");
  if (parts.length === 3) {
    return `${parts[0].toUpperCase()} · ${parts[1]}/${parts[2]}`;
  }
  return riftboundId.toUpperCase();
}

/** Parte «-124-298» / «-007a-298» comum a todos os sets com esse número. */
export function riftboundIdSuffix(parsed: ParsedCollectorNumber): string {
  return `-${parsed.number}-${parsed.total}`;
}
