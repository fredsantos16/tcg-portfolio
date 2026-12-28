import { formatTilePerformancePt } from "@/lib/format";
import type { TileUnitPerformance } from "@/lib/collection-performance";

export function CollectionTilePerformance({
  performance,
}: {
  performance: TileUnitPerformance | null;
}) {
  if (!performance) {
    return null;
  }

  const tone =
    performance.gainEur > 0
      ? "text-brand-teal"
      : performance.gainEur < 0
        ? "text-danger"
        : "text-muted";

  return (
    <p className={`mt-0.5 text-xs font-medium tabular-nums ${tone}`}>
      <span className="sr-only">Desempenho por carta: </span>
      {formatTilePerformancePt(performance.gainEur, performance.ratio)}
    </p>
  );
}
