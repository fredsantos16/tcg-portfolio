import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBulkCards } from "../src/lib/rifthunt";

const baseCard = {
  printing_id: "30aa0102-9a43-4a0e-9a54-3c3b0d6d1a10",
  riftboundId: "opp-269-298",
  name: "Sett, The Boss",
  set: "OPP",
};

describe("RiftHunt bulk cards", () => {
  it("accepts cards still without Cardmarket data (null fields)", () => {
    const parsed = parseBulkCards({
      fetched: "2026-12-26T04:00:00Z",
      cards: [{ ...baseCard, cardmarketId: null, cardmarketUrl: null, imgUrl: null }],
    });
    assert.equal(parsed.cards[0].cardmarketUrl, null);
  });

  it("accepts cards with the optional fields missing", () => {
    const parsed = parseBulkCards({ fetched: "2026-12-26T04:00:00Z", cards: [baseCard] });
    assert.equal(parsed.cards[0].cardmarketUrl, undefined);
  });

  it("accepts catalog finishes from RiftHunt", () => {
    const parsed = parseBulkCards({
      fetched: "2026-12-26T04:00:00Z",
      cards: [{ ...baseCard, finishes: ["foil"] }],
    });
    assert.deepEqual(parsed.cards[0].finishes, ["foil"]);
  });

  it("accepts finishes: null like other optional Cardmarket fields", () => {
    const parsed = parseBulkCards({
      fetched: "2026-12-26T04:00:00Z",
      cards: [{ ...baseCard, finishes: null }],
    });
    assert.equal(parsed.cards[0].finishes, null);
  });

  it("still rejects cards without an identifier", () => {
    assert.throws(() =>
      parseBulkCards({ fetched: "x", cards: [{ ...baseCard, printing_id: null }] }),
    );
  });
});
