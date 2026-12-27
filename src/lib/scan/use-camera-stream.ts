"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraPhase = "idle" | "starting" | "live" | "denied" | "unavailable";

type Options = {
  /** Resolução ideal pedida (o browser escolhe a mais próxima suportada). */
  idealWidth: number;
  idealHeight: number;
  onError: (message: string) => void;
};

function stopTracks(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) {
    track.stop();
  }
}

/** Abre a câmara (traseira por defeito) num `<video>` e fecha-a ao desmontar. */
export function useCameraStream({ idealWidth, idealHeight, onError }: Options) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Cada pedido à câmara recebe um número; respostas de pedidos antigos
  // (troca de câmara, remontagem do componente) são descartadas.
  const requestIdRef = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [phase, setPhase] = useState<CameraPhase>("idle");
  const [facingUser, setFacingUser] = useState(false);

  const stopStream = useCallback(() => {
    stopTracks(streamRef.current);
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

    const requestId = ++requestIdRef.current;
    const isStale = () => requestId !== requestIdRef.current;
    stopStream();
    setPhase("starting");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: facingUser ? "user" : { ideal: "environment" },
          width: { ideal: idealWidth },
          height: { ideal: idealHeight },
        },
      });
    } catch (err) {
      if (isStale()) {
        return;
      }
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
      return;
    }

    if (isStale()) {
      stopTracks(stream);
      return;
    }
    streamRef.current = stream;
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      try {
        await video.play();
      } catch (err) {
        // AbortError: o play() foi interrompido por um novo srcObject — o
        // `autoPlay` do <video> retoma sozinho.
        const aborted = err instanceof DOMException && err.name === "AbortError";
        if (isStale()) {
          return;
        }
        if (!aborted) {
          stopStream();
          setPhase("unavailable");
          onErrorRef.current("Não foi possível mostrar a imagem da câmara. Tenta outra vez.");
          return;
        }
      }
    }
    if (!isStale()) {
      setPhase("live");
    }
  }, [facingUser, idealHeight, idealWidth, stopStream]);

  const cancelPendingRequest = useCallback(() => {
    requestIdRef.current++;
  }, []);

  useEffect(() => {
    void startStream();
    return () => {
      cancelPendingRequest();
      stopStream();
    };
  }, [cancelPendingRequest, startStream, stopStream]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        cancelPendingRequest();
        stopStream();
      } else if (document.visibilityState === "visible") {
        void startStream();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [cancelPendingRequest, startStream, stopStream]);

  const toggleFacing = useCallback(() => setFacingUser((v) => !v), []);

  /** O `<video>` tem frames e dimensões conhecidas. */
  const isReady = useCallback(() => {
    const video = videoRef.current;
    return Boolean(video && video.videoWidth > 0 && video.videoHeight > 0);
  }, []);

  return { videoRef, phase, startStream, toggleFacing, isReady };
}
