"use client";

import { Camera, RefreshCw } from "lucide-react";
import { useState } from "react";
import { ScanCameraFrame } from "@/components/scan-camera-frame";
import {
  computeTableGridCells,
  TABLE_PREVIEW_ASPECT_RATIO,
} from "@/lib/scan/grid-layout";
import { useCameraStream } from "@/lib/scan/use-camera-stream";

type Props = {
  disabled?: boolean;
  onMesaCapture: (files: File[]) => void;
  onProcessingChange?: (active: boolean) => void;
  onError: (message: string) => void;
};

const TABLE_GUIDES = computeTableGridCells(TABLE_PREVIEW_ASPECT_RATIO);

export function ScanTableGridCamera({
  disabled,
  onMesaCapture,
  onProcessingChange,
  onError,
}: Props) {
  // 6 cartas num frame: pedir a maior resolução disponível para o texto ser legível.
  const { videoRef, phase, startStream, toggleFacing, isReady } = useCameraStream({
    idealWidth: 3840,
    idealHeight: 2160,
    onError,
  });
  const [capturing, setCapturing] = useState(false);

  async function captureMesa() {
    const video = videoRef.current;
    if (!video || phase !== "live" || disabled || capturing) {
      return;
    }
    if (!isReady()) {
      onError("A câmara ainda está a arrancar. Espera um instante e tenta outra vez.");
      return;
    }

    setCapturing(true);
    onProcessingChange?.(true);
    try {
      const { captureGuidesFromVideo } = await import("@/lib/scan/crop-grid-image");
      const cellFiles = await captureGuidesFromVideo(video, TABLE_GUIDES, `mesa-${Date.now()}`);
      onMesaCapture(cellFiles);
    } catch {
      onError("Não foi possível processar a foto da mesa. Tenta outra vez com mais luz.");
    } finally {
      setCapturing(false);
      onProcessingChange?.(false);
    }
  }

  return (
    <div className="space-y-3">
      <ScanCameraFrame
        videoRef={videoRef}
        phase={phase}
        aspectRatio={TABLE_PREVIEW_ASPECT_RATIO}
        guides={TABLE_GUIDES}
        className="mx-auto max-w-lg"
      >
        {capturing ? (
          <div className="absolute inset-0 flex items-center justify-center bg-brand-dark-teal/70 text-sm text-brand-off-white">
            A recortar as 6 cartas…
          </div>
        ) : null}
      </ScanCameraFrame>

      <div className="scan-capture-actions flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || phase !== "live" || capturing}
          onClick={() => void captureMesa()}
          className="btn-mint inline-flex min-h-11 flex-1 items-center justify-center gap-2 sm:flex-none"
        >
          <Camera size={18} aria-hidden />
          Fotografar mesa (2×3)
        </button>
        <button
          type="button"
          disabled={disabled || phase === "starting" || capturing}
          onClick={toggleFacing}
          className="btn-ghost min-h-11 border border-border px-4 text-sm"
          title="Alternar câmara frontal / traseira"
        >
          <RefreshCw size={16} aria-hidden />
          <span className="sr-only">Alternar câmara</span>
        </button>
        {(phase === "denied" || phase === "unavailable") && (
          <button
            type="button"
            className="btn-ghost min-h-11 text-sm"
            onClick={() => void startStream()}
          >
            Tentar outra vez
          </button>
        )}
      </div>
      <p className="text-xs text-muted">
        Fotografa de cima, com o telemóvel paralelo à mesa e luz uniforme (sem
        reflexos nas sleeves). Encaixa cada carta no seu contorno — o recorte é
        exactamente o que vês. Células sem carta são ignoradas automaticamente.
      </p>
    </div>
  );
}
