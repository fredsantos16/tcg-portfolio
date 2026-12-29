import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPlayClock, snapshotPlayClock } from "../src/lib/play/clock";
import {
  createMatch,
  currentGame,
  declareDraw,
  gamesWon,
  scoreGame,
  scorePoint,
  startNextGame,
  undoLastPoint,
} from "../src/lib/play/match";
import { toSavedPlayMatch } from "../src/lib/play/serialize";
import { summarizePlayStats } from "../src/lib/play/stats";
import { parseSavedPlayMatch } from "../src/lib/play/validate-saved";

function baseSetup() {
  return {
    game: "riftbound" as const,
    format: "bo1" as const,
    timeLimitSeconds: 3600,
    selfLegend: "Ahri, Nine-Tailed Fox",
    opponentLegend: "Jinx, Loose Cannon",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
    firstPlayer: "self" as const,
  };
}

function scoreMany(
  match: ReturnType<typeof createMatch>,
  side: "self" | "opponent",
  count: number,
  method: "hold" | "conquer" | "ability" = "conquer",
) {
  let next = match;
  for (let i = 0; i < count; i += 1) {
    next = scorePoint(next, side, method, 1_000 + i);
  }
  return next;
}

test("um jogo acaba aos 8 pontos e o Best of 1 fecha a partida", () => {
  let match = createMatch(baseSetup(), { id: "11111111-1111-4111-8111-111111111111", startedAt: 0 });
  match = scoreMany(match, "self", 7, "hold");
  assert.equal(match.phase, "playing");
  assert.deepEqual(scoreGame(currentGame(match)), { self: 7, opponent: 0 });
  match = scorePoint(match, "self", "ability", 50);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "win");
  assert.equal(currentGame(match).winner, "self");
});

test("undo reabre o jogo depois do ponto da vitória", () => {
  let match = createMatch(baseSetup(), { startedAt: 0 });
  match = scoreMany(match, "opponent", 8, "conquer");
  assert.equal(match.result, "loss");
  match = undoLastPoint(match);
  assert.equal(match.phase, "playing");
  assert.equal(match.result, null);
  assert.deepEqual(scoreGame(currentGame(match)), { self: 0, opponent: 7 });
});

test("Best of 3 pede novo jogo até alguém ganhar dois", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { startedAt: 0 },
  );
  match = scoreMany(match, "self", 8);
  assert.equal(match.phase, "between_games");
  match = startNextGame(match, {
    firstPlayer: "opponent",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
  });
  match = scoreMany(match, "self", 8, "hold");
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "win");
  assert.deepEqual(gamesWon(match), { self: 2, opponent: 0 });
});

test("o empate só é aceite com o tempo esgotado", () => {
  let match = createMatch(baseSetup(), { startedAt: 0 });
  match = scorePoint(match, "self", "hold", 10);
  assert.equal(declareDraw(match, 20, false).phase, "playing");
  match = declareDraw(match, 3_600_000, true);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "draw");
});

test("o relógio conta para trás e depois mostra o extra com +", () => {
  assert.equal(formatPlayClock(3600), "1:00:00");
  assert.equal(formatPlayClock(75), "1:15");
  const live = snapshotPlayClock(0, 3600, 10_000);
  assert.equal(live.expired, false);
  assert.equal(live.label, "59:50");
  const over = snapshotPlayClock(0, 60, 75_000);
  assert.equal(over.expired, true);
  assert.equal(over.label, "+0:15");
});

test("as estatísticas cruzam legends, battlefields e quem começou", () => {
  let match = createMatch(baseSetup(), {
    id: "11111111-1111-4111-8111-111111111111",
    startedAt: 0,
  });
  match = scoreMany(match, "self", 8, "hold");
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 10_000));
  const stats = summarizePlayStats([saved]);
  assert.equal(stats.record.wins, 1);
  assert.equal(stats.vsOpponentLegend[0]?.key, "Jinx, Loose Cannon");
  assert.equal(stats.vsSelfBattlefield[0]?.key, "Bandle Tree");
  assert.equal(stats.firstPlayer.find((row) => row.key === "self")?.wins, 1);
  assert.equal(stats.pointsByMethod.self.hold, 8);
});
