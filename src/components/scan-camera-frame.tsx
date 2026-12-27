"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";
import { type NormalizedRect, rectToPercentStyle } from "@/lib/scan/grid-layout";
import type { CameraPhase } from "@/lib/scan/use-camera-stream";

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  phase: CameraPhase;
  /** Proporção largura/altura da caixa — tem de ser a usada para calcular as guias. */
  aspectRatio: number;
  guides: NormalizedRect[];
  /** Conteúdo sobreposto (p.ex. estado «a recortar»). */
  children?: ReactNode;
  className?: string;
};

/**
 * Pré-visualização da câmara com guias em forma de carta. As guias são
 * posicionadas em percentagem desta caixa; a captura usa as mesmas
 * coordenadas e o mapeamento `object-fit: cover` para recortar o frame.
 */
export function ScanCameraFrame({
  videoRef,
  phase,
  aspectRatio,
  guides,
  children,
  className = "",
}: Props) {
  return (
    <div
      className={`scan-camera-frame relative w-full overflow-hidden rounded-2xl bg-brand-dark-teal ring-1 ring-brand-teal/20 ${className}`}
      style={
        {
          aspectRatio,
          "--scan-camera-aspect": String(aspectRatio),
        } as CSSProperties
      }
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`scan-camera-video pointer-events-none absolute inset-0 z-0 h-full w-full object-cover ${phase === "live" ? "opacity-100" : "opacity-0"}`}
      />
      {phase === "live" ? (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {guides.map((guide, i) => (
            <div
              key={i}
              className="absolute rounded-[6%/4.5%] border-2 border-dashed border-brand-aquamarine shadow-[0_0_0_1px_rgba(0,45,51,0.45)]"
              style={rectToPercentStyle(guide)}
            >
              {guides.length > 1 ? (
                <span className="absolute left-1 top-1 rounded-full bg-brand-dark-teal/75 px-1.5 text-[10px] font-semibold text-brand-off-white">
                  {i + 1}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {phase !== "live" ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-brand-off-white">
          {phase === "starting" ? (
            <p>A abrir câmara…</p>
          ) : phase === "denied" ? (
            <p>Permite o acesso à câmara para continuar.</p>
          ) : (
            <p>Câmara indisponível neste dispositivo ou browser.</p>
          )}
        </div>
      ) : null}
      {children ? <div className="relative z-10">{children}</div> : null}
    </div>
  );
}
