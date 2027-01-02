/**
 * Normaliza a pesquisa do catálogo para nomes com apóstrofo e vírgula.
 * `K'sante` encontra `K'Sante`, e `riven broken blade` encontra
 * `Riven, Broken Blade`. A mesma regra aplica-se ao texto gravado.
 */
export function normalizePrintingSearchQuery(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
