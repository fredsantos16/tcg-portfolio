import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import sharp from "sharp";
import { MAX_LIVE_BATCH } from "../src/lib/scan/batch-limits";
import {
  fitScanUploadSize,
  parseScanApiJson,
  SCAN_SESSION_SAFE_BODY_BYTES,
  SCAN_UPLOAD_MAX_WIDTH,
  scanAnalyzeFailureMessage,
  scanSessionBodyExceedsSafeLimit,
  scanSessionRequestBody,
  scanUploadAttempts,
  scanUploadDataUrlBudget,
  utf8ByteLength,
  VERCEL_FUNCTION_BODY_LIMIT_BYTES,
} from "../src/lib/scan/scan-upload";

const SLEEVED = path.join(
  import.meta.dirname,
  "fixtures/scan-photos/single-card-sleeved.jpg",
);

async function jpegDataUrl(
  src: string | Buffer,
  width: number,
  height: number,
  quality: number,
): Promise<string> {
  const buf = await sharp(src)
    .resize(width, height, { fit: "fill" })
    .jpeg({ quality })
    .toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

async function encodeLikeUpload(src: string, dataUrlBudget: number): Promise<string> {
  const meta = await sharp(src).metadata();
  const srcWidth = meta.width ?? SCAN_UPLOAD_MAX_WIDTH;
  const srcHeight = meta.height ?? Math.round(SCAN_UPLOAD_MAX_WIDTH / (744 / 1039));
  let last = "";
  for (const attempt of scanUploadAttempts()) {
    const size = fitScanUploadSize(srcWidth, srcHeight, attempt.maxWidth);
    last = await jpegDataUrl(src, size.width, size.height, Math.round(attempt.quality * 100));
    if (last.length <= dataUrlBudget) {
      return last;
    }
  }
  return last;
}

describe("scan upload: limite de corpo do pedido", () => {
  it("13 cartas reais a 744 px qualidade 0,92 ultrapassam o limite da Vercel", async () => {
    const dataUrl = await jpegDataUrl(SLEEVED, 744, 1039, 92);
    const body = scanSessionRequestBody(
      Array.from({ length: 13 }, () => ({ dataUrl, mimeType: "image/jpeg" })),
    );
    assert.ok(
      utf8ByteLength(body) > VERCEL_FUNCTION_BODY_LIMIT_BYTES,
      `corpo ${utf8ByteLength(body)} B devia exceder ${VERCEL_FUNCTION_BODY_LIMIT_BYTES}`,
    );
  });

  it("um booster de 14 cartas comprimido cabe no tecto seguro", async () => {
    const budget = scanUploadDataUrlBudget(MAX_LIVE_BATCH);
    const dataUrl = await encodeLikeUpload(SLEEVED, budget);
    assert.ok(dataUrl.length <= budget, `data URL ${dataUrl.length} > orçamento ${budget}`);
    const body = scanSessionRequestBody(
      Array.from({ length: MAX_LIVE_BATCH }, () => ({
        dataUrl,
        mimeType: "image/jpeg",
        ocr: { nameTexts: ["Ahri"], numberTexts: ["OGN 001/298"], looksEmpty: false },
      })),
    );
    assert.equal(scanSessionBodyExceedsSafeLimit(body), false);
    assert.ok(utf8ByteLength(body) < VERCEL_FUNCTION_BODY_LIMIT_BYTES);
    assert.ok(utf8ByteLength(body) <= SCAN_SESSION_SAFE_BODY_BYTES);
  });

  it("reduz fotos maiores do que a largura oficial sem ampliar as mais pequenas", () => {
    assert.deepEqual(fitScanUploadSize(1116, 1558, 744), { width: 744, height: 1039 });
    const small = fitScanUploadSize(400, 560, 744);
    assert.equal(small.width, 400);
    assert.equal(small.height, 560);
  });
});

describe("scan upload: mensagens quando a resposta não é JSON", () => {
  it("413 em texto simples da Vercel pede para reduzir o lote", () => {
    const bodyText = "Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE\n";
    assert.equal(parseScanApiJson(bodyText), null);
    assert.match(
      scanAnalyzeFailureMessage({ status: 413, bodyText, parsed: null }),
      /demasiado grande/,
    );
  });

  it("HTML de login ou sessão expirada pede para entrar outra vez", () => {
    assert.match(
      scanAnalyzeFailureMessage({
        status: 401,
        bodyText: JSON.stringify({ error: "Unauthorized" }),
        parsed: { error: "Unauthorized" },
      }),
      /sessão expirou/,
    );
    assert.match(
      scanAnalyzeFailureMessage({
        status: 200,
        bodyText: "<!DOCTYPE html><html lang=\"pt-PT\">",
        parsed: null,
      }),
      /inesperada/,
    );
  });

  it("a foto de teste existe no repositório", () => {
    assert.ok(readFileSync(SLEEVED).length > 10_000);
  });
});
