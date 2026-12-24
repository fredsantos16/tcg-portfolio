"use client";

import { Camera, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  disabled?: boolean;
  capturesInBatch: number;
  maxCaptures: number;
  onCapture: (file: File) => void;
  onError: (message: string) => void;
};

type CameraPhase = "idle" | "starting" | "live" | "denied" | "unavailable";

export function ScanLiveCamera({
  disabled,
  capturesInBatch,
  maxCaptures,
  onCapture,
  onError,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [phase, setPhase] = useState<CameraPhase>("idle");
  const [facingUser, setFacingUser] = useState(false);
  const atMax = capturesInBatch >= maxCaptures;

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

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || phase !== "live" || atMax || disabled) {
      return;
    }
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      onError("A câmara ainda está a arrancar. Espera um instante e tenta outra vez.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onError("Não foi possível capturar a imagem.");
      return;
    }
    ctx.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.9);
    });
    if (!blob) {
      onError("Não foi possível guardar a foto.");
      return;
    }
    const file = new File([blob], `scan-${Date.now()}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    onCapture(file);
  }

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
        {atMax ? (
          <div className="absolute inset-x-0 bottom-0 bg-brand-dark-teal/85 px-3 py-2 text-center text-xs text-brand-off-white">
            Limite de {maxCaptures} cartas neste lote — analisa ou remove uma foto.
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || phase !== "live" || atMax}
          onClick={() => void captureFrame()}
          className="btn-mint inline-flex min-h-11 flex-1 items-center justify-center gap-2 sm:flex-none"
        >
          <Camera size={18} aria-hidden />
          Capturar carta
        </button>
        <button
          type="button"
          disabled={disabled || phase === "starting"}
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
        {capturesInBatch === 0
          ? "Aponta a câmara à carta e carrega em Capturar. Podes juntar várias antes de analisar."
          : `${capturesInBatch} de ${maxCaptures} neste lote`}
      </p>
    </div>
  );
}