"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CardArtImage } from "@/components/card-art-image";
import { CardArtLightbox } from "@/components/card-art-lightbox";
import { CardPriceChart } from "@/components/card-price-chart";
import { CollectionTilePerformance } from "@/components/collection-tile-performance";
import type { TileUnitPerformance } from "@/lib/collection-performance";
import {
  displayUnitEurTrend,
  type CollectionGroup,
} from "@/lib/collection-groups";
import { formatEurPt } from "@/lib/format";
import type { FinishPriceHistory } from "@/lib/price-history-math";
import type { CardFinishOption } from "@/lib/printings/available-finishes";

const FINISH_LABELS: Record<CardFinishOption, string> = {
  normal: "Normal",
  foil: "Foil",
};

export function CollectionCardDetail({
  group,
  performance,
  onClose,
}: {
  group: CollectionGroup | null;
  performance: TileUnitPerformance | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const lightboxWasOpenRef = useRef(false);
  const [series, setSeries] = useState<FinishPriceHistory[]>([]);
  const [chartError, setChartError] = useState<string | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [artOpen, setArtOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (group && !dialog.open) {
      dialog.showModal();
      // showModal() foca o primeiro controlo (a miniatura). O toque no
      // telemóvel trata esse foco como :focus-visible e desenha o anel teal.
      dialog.focus({ preventScroll: true });
    }
    if (!group && dialog.open) {
      dialog.close();
    }
  }, [group]);

  useEffect(() => {
    if (artOpen) {
      lightboxWasOpenRef.current = true;
      return;
    }
    if (!lightboxWasOpenRef.current) {
      return;
    }
    lightboxWasOpenRef.current = false;
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.focus({ preventScroll: true });
    }
  }, [artOpen]);

  useEffect(() => {
    if (!group) {
      setSeries([]);
      setChartError(null);
      setArtOpen(false);
      return;
    }
    let cancelled = false;
    setChartLoading(true);
    setChartError(null);
    fetch(`/api/printings/price-history?printingId=${encodeURIComponent(group.printingId)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("history");
        }
        return (await res.json()) as { series?: FinishPriceHistory[] };
      })
      .then((data) => {
        if (!cancelled) {
          const incoming = Array.isArray(data.series) ? data.series : [];
          const allowed = new Set(group.availableFinishes);
          setSeries(
            allowed.size > 0
              ? incoming.filter((entry) => allowed.has(entry.finish))
              : incoming,
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChartError("Não foi possível carregar o histórico de preço.");
          setSeries([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setChartLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [group]);

  return (
    <>
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="card-detail-dialog w-[min(100%,32rem)] rounded-2xl border-0 bg-surface p-0 text-foreground shadow-lg backdrop:bg-brand-dark-teal/45"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      {group ? (
        <div className="space-y-5 p-5">
          <div className="flex items-start gap-4">
            {group.imgUrl ? (
              <button
                type="button"
                className="shrink-0 rounded-lg shadow-sm transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-teal"
                aria-label={`Ver arte de ${group.name} em tamanho grande`}
                onClick={() => setArtOpen(true)}
              >
                <CardArtImage
                  src={group.imgUrl}
                  alt=""
                  cardType={group.cardType}
                  width={88}
                  height={123}
                  className="h-[123px] w-[88px] rounded-lg"
                />
              </button>
            ) : (
              <div className="h-[123px] w-[88px] rounded-lg bg-surface-elevated" />
            )}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg font-bold leading-snug">
                {group.name}
              </h2>
              <p className="mt-1 text-sm text-muted">{group.setCode}</p>
              <p className="mt-2 text-sm font-medium text-brand-teal">
                {displayUnitEurTrend(group) != null
                  ? formatEurPt(displayUnitEurTrend(group)!)
                  : "Sem preço"}
              </p>
              <CollectionTilePerformance performance={performance} />
              {group.pricedQuantity ? (
                <p className="mt-1 text-xs text-muted">
                  Total {formatEurPt(group.totalEurTrend)}
                </p>
              ) : null}
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="font-display text-brand-teal">Cópias</h3>
            <ul className="space-y-2">
              {group.copies.map((copy) => (
                <li
                  key={copy.finish}
                  className="flex items-center justify-between rounded-xl bg-surface-elevated/80 px-3 py-2 text-sm"
                >
                  <span>
                    {copy.quantity} {FINISH_LABELS[copy.finish].toLowerCase()}
                  </span>
                  <span className="font-medium text-brand-teal">
                    {copy.eurTrend != null
                      ? `${formatEurPt(copy.eurTrend)} / carta`
                      : "Sem preço"}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-brand-teal">Preço</h3>
            {chartLoading ? (
              <p className="text-sm text-muted">A carregar o histórico…</p>
            ) : chartError ? (
              <p className="text-sm text-danger">{chartError}</p>
            ) : (
              <CardPriceChart series={series} />
            )}
          </section>

          <button type="button" className="btn-mint w-full" onClick={onClose}>
            Fechar
          </button>
        </div>
      ) : null}
    </dialog>
    {group?.imgUrl ? (
      <CardArtLightbox
        open={artOpen}
        src={group.imgUrl}
        cardType={group.cardType}
        cardName={group.name}
        onClose={() => setArtOpen(false)}
      />
    ) : null}
    </>
  );
}
