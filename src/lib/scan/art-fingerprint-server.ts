import sharp from "sharp";
import { isLandscapeImageSize } from "@/lib/card-art";
import {
  type ArtFingerprint,
  computeArtFingerprint,
  computeArtQueryFingerprints,
} from "@/lib/scan/art-fingerprint";
import type { RgbaPixels } from "@/lib/scan/image-preprocess";

/**
 * Tamanho de trabalho de uma carta (metade do formato oficial 744×1039). As
 * imagens do catálogo e as cartas fotografadas passam pelo mesmo
 * redimensionamento antes de calcular a assinatura.
 */
export const CARD_FINGERPRINT_WIDTH = 372;
export const CARD_FINGERPRINT_HEIGHT = 519;
/** Imagens maiores do que isto não são cartas (protege o servidor). */
const MAX_INPUT_PIXELS = 40_000_000;

/**
 * Descodifica a carta para o formato de trabalho. Battlefields oficiais são
 * landscape: rodam 90° no sentido dos ponteiros do relógio **antes** do
 * resize 372×519, para não esmagar a arte. Cartas portrait não rodam.
 */
export async function decodeCardImage(image: Buffer): Promise<RgbaPixels> {
  const oriented = await sharp(image, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .toBuffer({ resolveWithObject: true });
  let pipeline = sharp(oriented.data, { limitInputPixels: MAX_INPUT_PIXELS });
  if (isLandscapeImageSize(oriented.info.width, oriented.info.height)) {
    pipeline = pipeline.rotate(90);
  }
  const { data, info } = await pipeline
    .resize(CARD_FINGERPRINT_WIDTH, CARD_FINGERPRINT_HEIGHT, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

/** Assinatura de uma imagem oficial do catálogo (carta inteira, ao alto). */
export async function referenceArtFingerprint(image: Buffer): Promise<ArtFingerprint> {
  return computeArtFingerprint(await decodeCardImage(image));
}

/** Assinaturas de uma carta fotografada e endireitada (várias janelas, nos dois sentidos). */
export async function queryArtFingerprints(image: Buffer): Promise<ArtFingerprint[]> {
  return computeArtQueryFingerprints(await decodeCardImage(image));
}
