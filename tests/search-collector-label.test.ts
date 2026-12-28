import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatSearchCollectorLabel,
  searchSuggestionDetail,
} from "../src/lib/printings/search-collector-label";

describe("formatSearchCollectorLabel", () => {
  it("mostra set e número no formato da carta", () => {
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "OGN",
        collectorNumber: 196,
        riftboundId: "ogn-196-298",
      }),
      "OGN 196/298",
    );
  });

  it("mantém o sufixo de arte alternativa e de signature", () => {
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "ogn",
        collectorNumber: 7,
        riftboundId: "ogn-007a-298",
      }),
      "OGN 007a/298",
    );
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "OGN",
        collectorNumber: 301,
        riftboundId: "ogn-301*-298",
      }),
      "OGN 301*/298",
    );
  });

  it("usa o código especial do catálogo quando não há total impresso no id base", () => {
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "RAD",
        collectorNumber: 1,
        riftboundId: "rad-r01",
      }),
      "RAD R01",
    );
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "SFD",
        collectorNumber: 3,
        riftboundId: "sfd-t03",
      }),
      "SFD T03",
    );
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "RAD",
        collectorNumber: 1,
        riftboundId: "rad-sp1-005",
      }),
      "RAD SP1/005",
    );
  });

  it("cai no collector_number quando o id não traz o número", () => {
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "OGN",
        collectorNumber: 196,
        riftboundId: "unknown",
      }),
      "OGN 196",
    );
  });

  it("devolve null quando a impressão não tem número", () => {
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "OGN",
        collectorNumber: null,
        riftboundId: null,
      }),
      null,
    );
    assert.equal(
      formatSearchCollectorLabel({
        setCode: "OGN",
        collectorNumber: null,
        riftboundId: "ogn",
      }),
      null,
    );
  });
});

describe("searchSuggestionDetail", () => {
  it("mostra o número quando existe e o set actual quando falta", () => {
    assert.equal(
      searchSuggestionDetail({
        setCode: "OGN",
        setName: "Origins",
        collectorNumber: 196,
        riftboundId: "ogn-196-298",
      }),
      "OGN 196/298",
    );
    assert.equal(
      searchSuggestionDetail({
        setCode: "OGN",
        setName: "Origins",
        collectorNumber: null,
        riftboundId: null,
      }),
      "OGN · Origins",
    );
  });
});
