/**
 * Pré-processamento de imagem para OCR, sobre píxeis RGBA crus (igual a
 * `ImageData.data`). Sem dependências do DOM para poder ser testado em Node.
 */

export type RgbaPixels = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

/** Luminância Rec. 601 por píxel (0–255). */
export function toGrayscale({ data, width, height }: RgbaPixels): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; p < gray.length; i += 4, p++) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return gray;
}

/**
 * «Brancura» por píxel: min(R, G, B). O texto das cartas Riftbound é branco
 * sobre faixas saturadas (laranja, vermelho, verde…) e molduras douradas; na
 * luminância estas faixas ficam tão claras como o texto, mas o canal mínimo
 * separa-os (só o branco tem os três canais altos).
 */
export function toWhiteness({ data, width, height }: RgbaPixels): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; p < out.length; i += 4, p++) {
    out[p] = Math.min(data[i], data[i + 1], data[i + 2]);
  }
  return out;
}

function histogram(gray: Uint8Array): Uint32Array {
  const hist = new Uint32Array(256);
  for (const v of gray) {
    hist[v]++;
  }
  return hist;
}

/** Estica o contraste entre os percentis `low`/`high` para 0–255. */
export function stretchContrast(gray: Uint8Array, low = 0.02, high = 0.98): Uint8Array {
  const hist = histogram(gray);
  const total = gray.length;
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * low) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v];
    if (acc >= total * (1 - high)) {
      hi = v;
      break;
    }
  }
  const out = new Uint8Array(gray.length);
  if (hi <= lo) {
    out.set(gray);
    return out;
  }
  const scale = 255 / (hi - lo);
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.max(0, Math.min(255, Math.round((gray[i] - lo) * scale)));
  }
  return out;
}

/** Limiar de Otsu (maximiza a variância entre classes). */
export function otsuThreshold(gray: Uint8Array): number {
  const hist = histogram(gray);
  const total = gray.length;
  let sumAll = 0;
  for (let v = 0; v < 256; v++) {
    sumAll += v * hist[v];
  }
  let sumBg = 0;
  let weightBg = 0;
  let bestVariance = -1;
  let threshold = 127;
  for (let v = 0; v < 256; v++) {
    weightBg += hist[v];
    if (weightBg === 0) {
      continue;
    }
    const weightFg = total - weightBg;
    if (weightFg === 0) {
      break;
    }
    sumBg += v * hist[v];
    const meanBg = sumBg / weightBg;
    const meanFg = (sumAll - sumBg) / weightFg;
    const variance = weightBg * weightFg * (meanBg - meanFg) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      threshold = v;
    }
  }
  return threshold;
}

/**
 * Binariza para texto preto sobre fundo branco (o que o Tesseract espera).
 * O texto das cartas Riftbound é claro sobre faixas escuras/coloridas, por isso
 * detecta a polaridade: a classe minoritária é tratada como texto.
 */
export function binarizeForText(gray: Uint8Array): Uint8Array {
  const stretched = stretchContrast(gray);
  const t = otsuThreshold(stretched);
  let bright = 0;
  for (const v of stretched) {
    if (v > t) {
      bright++;
    }
  }
  const textIsBright = bright < stretched.length / 2;
  const out = new Uint8Array(stretched.length);
  for (let i = 0; i < stretched.length; i++) {
    const isBright = stretched[i] > t;
    out[i] = isBright === textIsBright ? 0 : 255;
  }
  return out;
}

/** Escreve um canal cinzento num buffer RGBA (opaco). */
export function grayToRgba(gray: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(gray.length * 4);
  for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
    out[i] = gray[p];
    out[i + 1] = gray[p];
    out[i + 2] = gray[p];
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Fração de píxeis com contraste local forte (bordas, texto, arte). Uma carta
 * tem moldura, texto e ilustração; uma célula vazia (mesa lisa, tapete) quase
 * não tem. Calcular sobre uma versão reduzida (~100 px de largura) para que a
 * textura fina da mesa não conte.
 */
export function edgeDensity(gray: Uint8Array, width: number, height: number, minDelta = 28): number {
  if (width < 2 || height < 2) {
    return 0;
  }
  let edges = 0;
  let samples = 0;
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const i = y * width + x;
      const dx = Math.abs(gray[i + 1] - gray[i]);
      const dy = Math.abs(gray[i + width] - gray[i]);
      if (Math.max(dx, dy) >= minDelta) {
        edges++;
      }
      samples++;
    }
  }
  return edges / samples;
}

/**
 * Abaixo disto a célula é considerada vazia. Cartas (imagens oficiais
 * fotografadas com desfoque, rotação e reflexo) medem 0,17–0,37; uma mesa lisa
 * mede ≈0. Tapetes com ilustração podem passar o limiar — nesse caso a célula
 * fica «não reconhecida» em vez de ignorada, nunca o contrário.
 */
export const EMPTY_CELL_EDGE_DENSITY = 0.06;
