import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizePrintingSearchQuery } from "../src/lib/printings/search-query";

test("a pesquisa ignora apóstrofos rectos e curvos", () => {
  assert.equal(normalizePrintingSearchQuery("K'sante"), "ksante");
  assert.equal(normalizePrintingSearchQuery("K'Sante"), "ksante");
  assert.equal(normalizePrintingSearchQuery("K’Sante"), "ksante");
  assert.equal(normalizePrintingSearchQuery("K'Sante, Dauntless"), "ksante dauntless");
});

test("a pesquisa trata a vírgula das legends como espaço", () => {
  assert.equal(
    normalizePrintingSearchQuery("riven broken blade"),
    "riven broken blade",
  );
  assert.equal(
    normalizePrintingSearchQuery("Riven, Broken Blade"),
    "riven broken blade",
  );
});

test("a pesquisa mantém o número e o código do set", () => {
  assert.equal(normalizePrintingSearchQuery("UNL 090"), "unl 090");
  assert.equal(normalizePrintingSearchQuery("  ogn-196-298 "), "ogn 196 298");
});

function catalogSearchText(
  name: string,
  riftboundId: string,
  setCode: string,
  setName: string,
): string {
  return [name, name, riftboundId, setCode, setName].join(" ").toLowerCase();
}

test("ksante encontra o texto gravado de K'Sante", () => {
  const stored = catalogSearchText(
    "K'Sante, Dauntless",
    "rad-045-167",
    "RAD",
    "Radiance",
  );
  assert.equal(stored.includes("k'sante"), true);
  assert.equal(
    normalizePrintingSearchQuery(stored).includes(
      normalizePrintingSearchQuery("K'sante"),
    ),
    true,
  );
  assert.equal(
    normalizePrintingSearchQuery(stored).includes(
      normalizePrintingSearchQuery("K’Sante"),
    ),
    true,
  );
});

test("riven broken blade encontra Riven, Broken Blade", () => {
  const stored = catalogSearchText(
    "Riven, Broken Blade",
    "rad-043-167",
    "RAD",
    "Radiance",
  );
  assert.equal(stored.includes("riven broken blade"), false);
  assert.equal(
    normalizePrintingSearchQuery(stored).includes(
      normalizePrintingSearchQuery("riven broken blade"),
    ),
    true,
  );
});
