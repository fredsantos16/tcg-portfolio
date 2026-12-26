import sharp from "sharp";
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
const CARD_WIDTH = 372;
const CARD_HEIGHT = 519;
/** Imagens maiores do que isto não são cartas (protege o servidor). */
const MAX_INPUT_PIXELS = 40_000_000;

async function decodeCardImage(image: Buffer): Promise<RgbaPixels> {
  const { data, info } = await sharp(image, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize(CARD_WIDTH, CARD_HEIGHT, { fit: "fill" })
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
