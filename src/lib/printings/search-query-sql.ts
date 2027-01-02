import { sql, type SQLWrapper } from "drizzle-orm";

/** Os mesmos apóstrofos que `normalizePrintingSearchQuery` remove. */
const SEARCH_APOSTROPHES = "'\u2019`\u00b4";

/**
 * Texto de pesquisa do catálogo com a mesma normalização da caixa:
 * minúsculas, sem apóstrofo, e pontuação (incluindo a vírgula) como espaço.
 */
export function normalizedPrintingSearchText(searchText: SQLWrapper) {
  return sql`regexp_replace(regexp_replace(translate(lower(${searchText}), ${SEARCH_APOSTROPHES}, ''), '[^a-z0-9]+', ' ', 'g'), '\\s+', ' ', 'g')`;
}

/** `search_text` normalizado contém a pesquisa já normalizada. */
export function printingSearchTextMatches(
  searchText: SQLWrapper,
  normalizedQuery: string,
) {
  return sql`${normalizedPrintingSearchText(searchText)} LIKE ${`%${normalizedQuery}%`}`;
}
