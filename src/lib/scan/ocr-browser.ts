import { pickCardNameFromOcr } from "@/lib/scan/pick-card-name-from-ocr";

let workerPromise: Promise<import("tesseract.js").Worker> | null = null;

async function getOcrWorker(): Promise<import("tesseract.js").Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: () => {},
      });
      return worker;
    })();
  }
  return workerPromise;
}

export async function recognizeCardTextFromFile(file: File): Promise<string> {
  const worker = await getOcrWorker();
  const {
    data: { text },
  } = await worker.recognize(file);
  return text ?? "";
}

export async function recognizeCardNameFromFile(
  file: File,
): Promise<{ raw: string; name: string | null }> {
  const raw = await recognizeCardTextFromFile(file);
  const name = pickCardNameFromOcr(raw);
  return { raw, name };
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate();
    workerPromise = null;
  }
}