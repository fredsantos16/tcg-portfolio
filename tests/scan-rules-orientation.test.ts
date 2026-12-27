import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chooseOrientationByRulesText } from "../src/lib/scan/rules-orientation";

describe("chooseOrientationByRulesText", () => {
  it("fica com a orientação em que as regras se lêem", () => {
    assert.equal(chooseOrientationByRulesText(120, 4), "upright");
    assert.equal(chooseOrientationByRulesText(3, 98), "flipped");
  });

  it("não decide quando as duas leituras são fracas ou parecidas", () => {
    assert.equal(chooseOrientationByRulesText(10, 2), "unknown");
    assert.equal(chooseOrientationByRulesText(40, 36), "unknown");
    assert.equal(chooseOrientationByRulesText(0, 0), "unknown");
  });
});
