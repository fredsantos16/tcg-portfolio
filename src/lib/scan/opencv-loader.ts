import type * as OpenCvModule from "@techstark/opencv-js";

export type OpenCv = typeof OpenCvModule;

type RuntimeModule = OpenCv & { onRuntimeInitialized?: () => void };

let loading: Promise<{ cv: OpenCv }> | null = null;

/**
 * Carrega o OpenCV.js (≈3,4 MB comprimido) só quando o scan precisa dele.
 *
 * Devolve `{ cv }` em vez do módulo directamente: o módulo Emscripten tem um
 * método `then`, e devolvê-lo de uma Promise faz o JavaScript tratá-lo como
 * outra Promise (fica pendurado).
 */
export function loadOpenCv(): Promise<{ cv: OpenCv }> {
  if (!loading) {
    loading = (async () => {
      const imported = (await import("@techstark/opencv-js")) as unknown as {
        default?: RuntimeModule;
      } & RuntimeModule;
      const cv = imported.default ?? imported;
      if (typeof cv.Mat !== "function") {
        await new Promise<void>((resolve) => {
          cv.onRuntimeInitialized = () => resolve();
        });
      }
      return { cv };
    })().catch((err: unknown) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}
