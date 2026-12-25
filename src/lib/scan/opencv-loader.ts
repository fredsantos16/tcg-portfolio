import type * as OpenCvModule from "@techstark/opencv-js";

export type OpenCv = typeof OpenCvModule;

type RuntimeModule = OpenCv & { onRuntimeInitialized?: () => void };

let loading: Promise<{ cv: OpenCv }> | null = null;

/**
 * Carrega o OpenCV.js (≈3,4 MB comprimido) só quando o scan precisa dele.
 * O import passa por `opencv-runtime.ts`, que retira o `then` do módulo
 * Emscripten (senão o `import()` nunca termina e congela a página).
 */
export function loadOpenCv(): Promise<{ cv: OpenCv }> {
  if (!loading) {
    loading = (async () => {
      const { default: imported } = await import("@/lib/scan/opencv-runtime");
      const cv = imported as RuntimeModule;
      if (typeof cv.Mat !== "function") {
        await new Promise<void>((resolve) => {
          cv.onRuntimeInitialized = () => resolve();
          if (typeof cv.Mat === "function") {
            resolve();
          }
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
