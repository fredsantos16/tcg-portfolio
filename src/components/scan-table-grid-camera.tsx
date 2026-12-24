"use client";

import { Camera, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TABLE_GRID_COLS, TABLE_GRID_ROWS } from "@/lib/scan/grid-layout";

type Props = {
  disabled?: boolean;
  onMesaCapture: (files: File[]) => void;
  onProcessingChange?: (active: boolean) => void;
  onError: (message: string) => void;
};

type CameraPhase = "idle" | "starting" | "live" | "denied" | "unavailable";

export function ScanTableGridCamera({
  disabled,
  onMesaCapture,
  onProcessingChange,
  onError,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [phase, setPhase] = useState<CameraPhase>("idle");
  const [facingUser, setFacingUser] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const stopStream = useCallback(() => {
    for (const track of streamRef.current?.getTracks() ?? []) {
      track.stop();
    }
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startStream = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPhase("unavailable");
      onErrorRef.current(
        "Este browser não suporta câmara na página. Usa ficheiros ou abre no telemóvel com HTTPS.",
      );
      return;
    }

    stopStream();
    setPhase("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: facingUser ? "user" : { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setPhase("live");
    } catch (err) {
      stopStream();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPhase("denied");
        onErrorRef.current(
          "Sem permissão para a câmara. Permite o acesso nas definições do browser e tenta outra vez.",
        );
        return;
      }
      setPhase("unavailable");
      onErrorRef.current(
        "Não foi possível abrir a câmara. Confirma que estás em HTTPS (ou localhost) e que nenhuma outra app está a usá-la.",
      );
    }
  }, [facingUser, stopStream]);

  useEffect(() => {
    void startStream();
    return () => {
      stopStream();
    };
  }, [startStream, stopStream]);

  async function captureMesa() {
    const video = videoRef.current;
    if (!video || phase !== "live" || disabled || capturing) {
      return;
    }
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      onError("A câmara ainda está a arrancar. Espera um instante e tenta outra vez.");
      return;
    }

    setCapturing(true);
    onProcessingChange?.(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        onError("Não foi possível capturar a imagem.");
        return;
      }
      ctx.drawImage(video, 0, 0);

      const { cropTableGridFromCanvas } = await import(
        "@/lib/scan/crop-grid-image"
      );
      const cellFiles = await cropTableGridFromCanvas(
        canvas,
        `mesa-${Date.now()}`,
      );
      onMesaCapture(cellFiles);
    } catch {
      onError("Não foi possível processar a foto da mesa. Tenta outra vez com mais luz.");
    } finally {
      setCapturing(false);
      onProcessingChange?.(false);
    }
  }

  const gridCells = TABLE_GRID_ROWS * TABLE_GRID_COLS;

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-brand-dark-teal ring-1 ring-brand-teal/20">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${phase === "live" ? "opacity-100" : "opacity-0"}`}
        />
        {phase === "live" ? (
          <div
            className="pointer-events-none absolute inset-[5%] grid gap-[2.5%]"
            style={{
              gridTemplateColumns: `repeat(${TABLE_GRID_COLS}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${TABLE_GRID_ROWS}, minmax(0, 1fr))`,
            }}
            aria-hidden
          >
            {Array.from({ length: gridCells }, (_, i) => (
              <div
                key={i}
                className="rounded-lg border-2 border-dashed border-brand-off-white/70 bg-brand-off-white/5 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)]"
              />
            ))}
          </div>
        ) : null}
        {phase !== "live" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-brand-off-white">
            {phase === "starting" ? (
              <p>A abrir câmara…</p>
            ) : phase === "denied" ? (
              <p>Permite o acesso à câmara para continuar.</p>
            ) : (
              <p>Câmara indisponível neste dispositivo ou browser.</p>
            )}
          </div>
        ) : null}
        {capturing ? (
          <div className="absolute inset-0 flex items-center justify-center bg-brand-dark-teal/70 text-sm text-brand-off-white">
            A recortar as 6 células…
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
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
          onClick={() => setFacingUser((v) => !v)}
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
        Coloca até 6 cartas nos quadrados (de cima, com luz uniforme). Cada
        célula vazia podes ignorar na confirmação. Uma foto gera 6 recortes
        automáticos.
      </p>
    </div>
  );
}