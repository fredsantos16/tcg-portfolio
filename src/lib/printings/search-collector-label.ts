/**
 * Etiqueta de set + número de coleção nas sugestões da pesquisa da Coleção.
 * Usa só campos já gravados no catálogo (`set_code`, `collector_number`,
 * `riftbound_id`). Exemplo: `OGN 196/298`.
 */

export type SearchCollectorFields = {
  setCode: string;
  collectorNumber?: number | null;
  riftboundId?: string | null;
};

const NUMBER_WITH_TOTAL = /^(\d+[a-z*]?)\/(\d+)$/i;
const SPECIAL_WITH_TOTAL = /^([a-z]+\d+[a-z*]?)\/(\d+)$/i;
const SPECIAL_TOKEN = /^[a-z]+\d+[a-z*]?$/i;

function formatSetCode(setCode: string): string | null {
  const set = setCode.trim().toUpperCase();
  return set.length > 0 ? set : null;
}

function formatPrintedNumber(token: string): string {
  if (/^\d/.test(token)) {
    return token.toLowerCase();
  }
  return token.toUpperCase();
}

function labelFromRiftboundId(set: string, riftboundId: string): string | null {
  const parts = riftboundId
    .trim()
    .toLowerCase()
    .split("-")
    .filter(Boolean);
  if (parts.length < 2) {
    return null;
  }

  const rest = parts.slice(1).join("/");
  const numbered = NUMBER_WITH_TOTAL.exec(rest);
  if (numbered) {
    return `${set} ${formatPrintedNumber(numbered[1]!)}/${numbered[2]}`;
  }

  const special = SPECIAL_WITH_TOTAL.exec(rest);
  if (special) {
    return `${set} ${formatPrintedNumber(special[1]!)}/${special[2]}`;
  }

  if (parts.length === 2 && SPECIAL_TOKEN.test(parts[1]!)) {
    return `${set} ${formatPrintedNumber(parts[1]!)}`;
  }

  return null;
}

function labelFromCollectorNumber(
  set: string,
  collectorNumber: number | null | undefined,
): string | null {
  if (typeof collectorNumber !== "number" || !Number.isFinite(collectorNumber)) {
    return null;
  }
  if (!Number.isInteger(collectorNumber) || collectorNumber < 0) {
    return null;
  }
  return `${set} ${String(collectorNumber).padStart(3, "0")}`;
}

/**
 * Devolve `OGN 196/298` (ou o código especial do catálogo, p.ex. `RAD R01`)
 * quando a impressão tem número. Sem número, devolve `null` para a UI manter
 * o nome e a imagem como até aqui.
 */
export function formatSearchCollectorLabel(
  fields: SearchCollectorFields,
): string | null {
  const set = formatSetCode(fields.setCode);
  if (!set) {
    return null;
  }

  if (fields.riftboundId) {
    const fromId = labelFromRiftboundId(set, fields.riftboundId);
    if (fromId) {
      return fromId;
    }
  }

  return labelFromCollectorNumber(set, fields.collectorNumber);
}

/** Linha secundária da sugestão: número quando existe; senão set · nome do set. */
export function searchSuggestionDetail(
  fields: SearchCollectorFields & { setName: string },
): string {
  return (
    formatSearchCollectorLabel(fields) ?? `${fields.setCode} · ${fields.setName}`
  );
}
