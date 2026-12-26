import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeFingerprintBatch, type FingerprintJob } from "../src/lib/sync/art-fingerprints";

const jobs = (n: number): FingerprintJob[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `id-${i}`,
    imgUrl: `https://img.example/${i}.png`,
    riftboundId: `ogn-${String(i).padStart(3, "0")}-298`,
  }));

/** Download falso: demora `ms` e respeita o cancelamento. */
const slow = (ms: number) => (url: string, signal: AbortSignal) =>
  new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => resolve(`fp:${url}`), ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    });
  });

describe("computeFingerprintBatch", () => {
  it("calcula o lote inteiro quando há tempo", async () => {
    const result = await computeFingerprintBatch(jobs(10), {
      deadline: Date.now() + 5_000,
      concurrency: 3,
      fingerprint: slow(5),
    });
    assert.equal(result.outcomes.length, 10);
    assert.equal(result.skipped, 0);
    assert.ok(result.outcomes.every((o) => o.fingerprint === `fp:${o.imgUrl}`));
  });

  it("respeita o prazo: cancela o que está em curso e adia o resto", async () => {
    const started = Date.now();
    const result = await computeFingerprintBatch(jobs(20), {
      deadline: started + 120,
      concurrency: 2,
      fingerprint: slow(50),
    });
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 250, `demorou ${elapsed} ms`);
    assert.ok(result.outcomes.length >= 2 && result.outcomes.length < 20);
    assert.equal(result.outcomes.length + result.skipped, 20);
    assert.ok(result.outcomes.every((o) => o.fingerprint !== null), "adiadas não contam como falhas");
  });

  it("não espera por um download que ignora o cancelamento", async () => {
    const started = Date.now();
    const result = await computeFingerprintBatch(jobs(3), {
      deadline: started + 50,
      fingerprint: () => new Promise<string>(() => {}),
    });
    assert.ok(Date.now() - started < 200);
    assert.deepEqual(result, { outcomes: [], skipped: 3 });
  });

  it("uma imagem que falha fica registada sem travar as outras", async () => {
    const result = await computeFingerprintBatch(jobs(4), {
      deadline: Date.now() + 5_000,
      fingerprint: async (url) => {
        if (url.endsWith("/2.png")) {
          throw new Error("HTTP 404");
        }
        return `fp:${url}`;
      },
    });
    assert.equal(result.skipped, 0);
    const failed = result.outcomes.filter((o) => o.fingerprint === null);
    assert.deepEqual(failed.map((o) => [o.id, o.error]), [["id-2", "HTTP 404"]]);
    assert.equal(result.outcomes.length, 4);
  });
});
