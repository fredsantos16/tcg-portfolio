import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadOpenCv } from "../src/lib/scan/opencv-loader";

describe("loadOpenCv", () => {
  it("resolve com um OpenCV pronto (sem ficar preso no `then` do Emscripten)", async () => {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("loadOpenCv não terminou em 20 s")), 20_000).unref();
    });
    const { cv } = await Promise.race([loadOpenCv(), timeout]);

    assert.equal(typeof cv.Mat, "function");
    assert.equal("then" in cv, false, "o módulo exposto não pode ser thenable");

    const mat = new cv.Mat(2, 2, cv.CV_8UC1);
    assert.equal(mat.rows, 2);
    mat.delete();
  });

  it("devolve sempre a mesma instância", async () => {
    const [a, b] = await Promise.all([loadOpenCv(), loadOpenCv()]);
    assert.equal(a.cv, b.cv);
  });
});
