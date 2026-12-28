/** Formata EUR no estilo português (ex. «1 234,56 €»). */
export function formatEurPt(value: number): string {
  return new Intl.NumberFormat("pt-PT", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

/**
 * Desempenho compacto do cartão da Coleção (ex. «+0,42€ (+8%)»).
 * O espaço antes do euro sai para caber no cartão; o sinal fica sempre visível.
 */
export function formatTilePerformancePt(gainEur: number, ratio: number): string {
  const euros = new Intl.NumberFormat("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(gainEur));
  const euroSign = gainEur > 0 ? "+" : gainEur < 0 ? "-" : "";
  const percentPoints = Math.round(ratio * 100);
  const percentSign = percentPoints > 0 ? "+" : percentPoints < 0 ? "-" : "";
  return `${euroSign}${euros}€ (${percentSign}${Math.abs(percentPoints)}%)`;
}

/** Data curta para eixos de gráfico (pt-PT). */
export function formatChartDatePt(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat("pt-PT", {
    day: "numeric",
    month: "short",
  }).format(d);
}