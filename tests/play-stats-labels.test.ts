import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { summarizePlayStats } from "../src/lib/play/stats";
import type { SavedPlayMatch } from "../src/lib/play/types";

test("o bloco de estatísticas chama-se Win Rate e mantém o recorte primeiro/segundo", () => {
  const source = readFileSync(
    new URL("../src/components/play/play-history.tsx", import.meta.url),
    "utf8",
  );

  assert.match(source, /<h3 className="font-display">Win Rate<\/h3>/);
  assert.match(source, /label="A começar primeiro"/);
  assert.match(source, /label="A começar em segundo"/);
  assert.doesNotMatch(source, /Quem começou/);
  assert.doesNotMatch(source, /label="Primeiro"/);
  assert.doesNotMatch(source, /label="Segundo"/);
  assert.match(source, /Primeiro a jogar:/);
});

test("o win rate a começar primeiro ou em segundo continua a ignorar empates e jogos sem início", () => {
  const match: SavedPlayMatch = {
    id: "m1",
    game: "riftbound",
    format: "bo3",
    timeLimitSeconds: 0,
    selfLegend: "Ahri, Nine-Tailed Fox",
    opponentLegend: "Jinx, Loose Cannon",
    firstPlayer: "self",
    result: "win",
    selfGamesWon: 2,
    opponentGamesWon: 0,
    overtimeSeconds: 0,
    startedAt: "2026-12-30T12:00:00.000Z",
    endedAt: "2026-12-30T12:20:00.000Z",
    games: [
      {
        index: 1,
        selfBattlefields: ["Bandle Tree"],
        opponentBattlefields: ["Baron Pit"],
        firstPlayer: "self",
        winner: "self",
        selfScore: 8,
        opponentScore: 3,
        endReason: "victory_score",
        points: [],
      },
      {
        index: 2,
        selfBattlefields: ["Bandle Tree"],
        opponentBattlefields: ["Baron Pit"],
        firstPlayer: "opponent",
        winner: null,
        selfScore: 4,
        opponentScore: 4,
        endReason: "agreed_draw",
        points: [],
      },
      {
        index: 3,
        selfBattlefields: ["Bandle Tree"],
        opponentBattlefields: ["Baron Pit"],
        firstPlayer: null,
        winner: "self",
        selfScore: 8,
        opponentScore: 6,
        endReason: "victory_score",
        points: [],
      },
    ],
  };

  const stats = summarizePlayStats([match]);
  assert.equal(stats.firstSecond.first.games, 1);
  assert.equal(stats.firstSecond.first.wins, 1);
  assert.equal(stats.firstSecond.first.winRate, 1);
  assert.equal(stats.firstSecond.second.games, 1);
  assert.equal(stats.firstSecond.second.draws, 1);
  assert.equal(stats.firstSecond.second.winRate, null);
  assert.equal(stats.firstSecond.excludedUnsetGames, 1);
});
