import assert from "node:assert/strict";
import { test } from "node:test";
import {
  playablePlayGames,
  solePlayableGame,
} from "../src/lib/games";

test("enquanto só o Riftbound for jogável, o Play salta o picker", () => {
  assert.deepEqual(playablePlayGames(), ["riftbound"]);
  assert.equal(solePlayableGame(), "riftbound");
});
