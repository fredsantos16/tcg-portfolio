import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canonicalPlayCardName,
  uniqueCanonicalNames,
} from "../src/lib/play/canonical-name";

test("agrupa variantes de legend no nome jogável", () => {
  assert.equal(
    canonicalPlayCardName("Ahri, Nine-Tailed Fox (Metal)"),
    "Ahri, Nine-Tailed Fox",
  );
  assert.deepEqual(
    uniqueCanonicalNames([
      "Ahri, Nine-Tailed Fox (Signature)",
      "Ahri, Nine-Tailed Fox",
      "Jinx, Loose Cannon",
    ]),
    ["Ahri, Nine-Tailed Fox", "Jinx, Loose Cannon"],
  );
});
