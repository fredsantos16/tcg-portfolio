"use client";

import { Camera, RefreshCw } from "lucide-react";
import { useState } from "react";
import { ScanCameraFrame } from "@/components/scan-camera-frame";
import {
  computeSingleCardGuide,
  SINGLE_CARD_PREVIEW_ASPECT_RATIO,
} from "@/lib/scan/grid-layout";
import { useCameraStream } from "@/lib/scan/use-camera-stream";

type Props = {
  disabled?: boolean;
  capturesInBatch: number;
  maxCaptures: number;
  onCapture: (file: File) => void;
  onError: (message: string) => void;
};

const CARD_GUIDES = [computeSingleCardGuide(SINGLE_CARD_PREVIEW_ASPECT_RATIO)];

export function ScanLiveCamera({
  disabled,
  capturesInBatch,
  maxCaptures,
  onCapture,
  onError,
}: Props) {
  const { videoRef, phase, startStream, toggleFacing, isReady } = useCameraStream({
    idealWidth: 1920,
    idealHeight: 1080,
    onError,
  });
  const [capturing, setCapturing] = useState(false);
  const atMax = capturesInBatch >= maxCaptures;

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || phase !== "live" || atMax || disabled || capturing) {
      return;
    }
    if (!isReady()) {
      onError("A câmara ainda está a arrancar. Espera um instante e tenta outra vez.");
      return;
    }
    setCapturing(true);
    try {
      const { captureGuidesFromVideo } = await import("@/lib/scan/crop-grid-image");
      const [file] = await captureGuidesFromVideo(video, CARD_GUIDES, `scan-${Date.now()}`);
      onCapture(file);
    } catch {
      onError("Não foi possível guardar a foto.");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="space-y-3">
      <ScanCameraFrame
        videoRef={videoRef}
        phase={phase}
        aspectRatio={SINGLE_CARD_PREVIEW_ASPECT_RATIO}
        guides={CARD_GUIDES}
        className="mx-auto max-w-sm"
      >
        {atMax ? (
          <div className="absolute inset-x-0 bottom-0 bg-brand-dark-teal/85 px-3 py-2 text-center text-xs text-brand-off-white">
            Limite de {maxCaptures} cartas neste lote — analisa ou remove uma foto.
          </div>
        ) : null}
      </ScanCameraFrame>

      <div className="scan-capture-actions flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || phase !== "live" || atMax || capturing}
          onClick={() => void captureFrame()}
          className="btn-mint inline-flex min-h-11 flex-1 items-center justify-center gap-2 sm:flex-none"
        >
          <Camera size={18} aria-hidden />
          Capturar carta
        </button>
        <button
          type="button"
          disabled={disabled || phase === "starting"}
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
        {capturesInBatch === 0
          ? "Encaixa a carta no contorno e carrega em Capturar — só a zona do contorno é lida. Podes juntar várias antes de analisar."
          : `${capturesInBatch} de ${maxCaptures} neste lote`}
      </p>
    </div>
  );
}
