import type { NormalizedRect } from "@/lib/scan/grid-layout";

export type Size = { width: number; height: number };

export type PixelRect = { sx: number; sy: number; sw: number; sh: number };

export type ObjectFit = "cover" | "contain";

/**
 * Transformação que o browser aplica a um `<video>`/`<img>` com `object-fit`
 * (posição central por defeito): pixel da fonte → pixel da caixa visível.
 */
export function computeObjectFitTransform(
  box: Size,
  source: Size,
  fit: ObjectFit,
): { scale: number; offsetX: number; offsetY: number } {
  if (box.width <= 0 || box.height <= 0 || source.width <= 0 || source.height <= 0) {
    throw new Error("Dimensões inválidas para mapear a pré-visualização.");
  }
  const scaleX = box.width / source.width;
  const scaleY = box.height / source.height;
  const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
  return {
    scale,
    offsetX: (box.width - source.width * scale) / 2,
    offsetY: (box.height - source.height * scale) / 2,
  };
}

/**
 * Converte um rectângulo normalizado da caixa de pré-visualização (o que o
 * utilizador vê) para pixels da fonte (frame da câmara ou foto), recortado aos
 * limites da fonte.
 *
 * Usar sempre as dimensões intrínsecas lidas no momento da captura
 * (`video.videoWidth/Height`): no iOS a stream roda com o telemóvel e passa de
 * 16:9 para 9:16.
 */
export function mapPreviewRectToSource(
  rect: NormalizedRect,
  box: Size,
  source: Size,
  fit: ObjectFit = "cover",
): PixelRect {
  const { scale, offsetX, offsetY } = computeObjectFitTransform(box, source, fit);

  const left = (rect.x * box.width - offsetX) / scale;
  const top = (rect.y * box.height - offsetY) / scale;
  const right = ((rect.x + rect.width) * box.width - offsetX) / scale;
  const bottom = ((rect.y + rect.height) * box.height - offsetY) / scale;

  const x0 = clamp(Math.round(left), 0, source.width - 1);
  const y0 = clamp(Math.round(top), 0, source.height - 1);
  const x1 = clamp(Math.round(right), x0 + 1, source.width);
  const y1 = clamp(Math.round(bottom), y0 + 1, source.height);

  return { sx: x0, sy: y0, sw: x1 - x0, sh: y1 - y0 };
}

/**
 * Para uma foto sem pré-visualização (ficheiro), trata a própria foto como se
 * fosse mostrada numa caixa com `boxAspectRatio` e `object-fit: cover`.
 */
export function mapRectForStillImage(
  rect: NormalizedRect,
  source: Size,
  boxAspectRatio: number,
): PixelRect {
  const box: Size =
    source.width / source.height > boxAspectRatio
      ? { width: source.height * boxAspectRatio, height: source.height }
      : { width: source.width, height: source.width / boxAspectRatio };
  return mapPreviewRectToSource(rect, box, source, "cover");
}

/**
 * Alarga um rectângulo `margin` (fração da sua largura/altura) para cada lado,
 * sem sair da fonte. Devolve o rectângulo alargado e a posição do original
 * dentro dele.
 */
export function expandPixelRect(
  rect: PixelRect,
  margin: number,
  source: Size,
): { outer: PixelRect; inner: PixelRect } {
  const x0 = clamp(Math.round(rect.sx - rect.sw * margin), 0, rect.sx);
  const y0 = clamp(Math.round(rect.sy - rect.sh * margin), 0, rect.sy);
  const x1 = clamp(Math.round(rect.sx + rect.sw * (1 + margin)), rect.sx + rect.sw, source.width);
  const y1 = clamp(Math.round(rect.sy + rect.sh * (1 + margin)), rect.sy + rect.sh, source.height);
  return {
    outer: { sx: x0, sy: y0, sw: x1 - x0, sh: y1 - y0 },
    inner: { sx: rect.sx - x0, sy: rect.sy - y0, sw: rect.sw, sh: rect.sh },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
