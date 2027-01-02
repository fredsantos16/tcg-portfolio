import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterScanCardVersions,
  isPromoRarity,
  isScanCardVersion,
} from "../src/lib/printings/card-versions";

const unsungSfd = {
  id: "sfd",
  setCode: "SFD",
  rarity: "Uncommon",
  collectorNumber: 167,
};
const unsungOpp = {
  id: "opp",
  setCode: "OPP",
  rarity: "Promo",
  collectorNumber: 167,
};
const unsungOtherSet = {
  id: "ogn",
  setCode: "OGN",
  rarity: "Uncommon",
  collectorNumber: 12,
};
const unsungSfdAlt = {
  id: "sfd-alt",
  setCode: "SFD",
  rarity: "Uncommon",
  collectorNumber: 167,
};

test("a raridade Promo ignora maiúsculas e espaços", () => {
  assert.equal(isPromoRarity("Promo"), true);
  assert.equal(isPromoRarity(" promo "), true);
  assert.equal(isPromoRarity("Uncommon"), false);
});

test("Unsung Hero em SFD mostra a promo OPP e esconde outra edição normal", () => {
  assert.equal(isScanCardVersion(unsungSfd, unsungOpp), true);
  assert.equal(isScanCardVersion(unsungSfd, unsungSfdAlt), true);
  assert.equal(isScanCardVersion(unsungSfd, unsungOtherSet), false);
  assert.deepEqual(
    filterScanCardVersions(unsungSfd, [
      unsungSfd,
      unsungOpp,
      unsungOtherSet,
      unsungSfdAlt,
    ]).map((card) => card.id),
    ["sfd", "opp", "sfd-alt"],
  );
});

test("a promo OPP de Unsung Hero ainda mostra a versão normal SFD", () => {
  assert.equal(isScanCardVersion(unsungOpp, unsungSfd), true);
  assert.equal(isScanCardVersion(unsungOpp, unsungOtherSet), false);
});
