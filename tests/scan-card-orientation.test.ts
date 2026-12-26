import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectCardOrientation, rotateRgba180 } from "../src/lib/scan/card-orientation";

const WIDTH = 60;
const HEIGHT = 84;

/** Carta simplificada: fundo `base`, e uma faixa `band` (fração da altura) com a cor `bandValue`. */
function card(base: number, band?: { from: number; to: number; value: number }) {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    const inBand = band && y >= band.from * HEIGHT && y < band.to * HEIGHT;
    const v = inBand ? band.value : base;
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { data, width: WIDTH, height: HEIGHT };
}

describe("detectCardOrientation", () => {
  it("caixa de texto branca em baixo → ao alto; rodada → virada", () => {
    const upright = card(60, { from: 0.64, to: 0.92, value: 230 });
    assert.equal(detectCardOrientation(upright), "upright");
    assert.equal(detectCardOrientation(rotateRgba180(upright)), "flipped");
  });

  it("decide com pouca luz: «branco» é relativo à própria carta", () => {
    const dim = card(25, { from: 0.64, to: 0.92, value: 120 });
    assert.equal(detectCardOrientation(dim), "upright");
  });

  it("sem caixa de texto branca (foil escura, carta uniforme) fica por decidir", () => {
    assert.equal(detectCardOrientation(card(90)), "unknown");
    assert.equal(detectCardOrientation(card(10, { from: 0.64, to: 0.92, value: 40 })), "unknown");
  });
});

describe("rotateRgba180", () => {
  it("duas rotações devolvem a imagem original", () => {
    const image = card(60, { from: 0.1, to: 0.2, value: 200 });
    image.data[0] = 7;
    assert.deepEqual(rotateRgba180(rotateRgba180(image)).data, image.data);
    assert.equal(rotateRgba180(image).data[image.data.length - 4], 7);
  });
});
