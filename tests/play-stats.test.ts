import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decidedWinRate,
  formatRecord,
  formatWinRate,
  summarizePlayStats,
} from "../src/lib/play/stats";
import type {
  PlayMatchResult,
  PlayPointMethod,
  PlaySide,
  SavedPlayMatch,
} from "../src/lib/play/types";

let matchSeq = 0;

function savedMatch(input: {
  result: PlayMatchResult;
  selfLegend?: string;
  opponentLegend?: string;
  selfGamesWon?: number;
  opponentGamesWon?: number;
  games: Array<{
    selfBattlefields?: string[];
    opponentBattlefields?: string[];
    firstPlayer?: PlaySide | null;
    winner: PlaySide | null;
    points?: Array<{ side: PlaySide; method: PlayPointMethod }>;
  }>;
}): SavedPlayMatch {
  matchSeq += 1;
  const games = input.games.map((game, index) => {
    const points = (game.points ?? []).map((point, seq) => ({
      seq: seq + 1,
      side: point.side,
      method: point.method,
    }));
    return {
      index: index + 1,
      selfBattlefields: game.selfBattlefields ?? ["Bandle Tree"],
      opponentBattlefields: game.opponentBattlefields ?? ["Baron Pit"],
      firstPlayer: game.firstPlayer === undefined ? "self" : game.firstPlayer,
      winner: game.winner,
      selfScore: points.filter((point) => point.side === "self").length,
      opponentScore: points.filter((point) => point.side === "opponent").length,
      endReason: game.winner ? ("victory_score" as const) : ("agreed_draw" as const),
      points,
    };
  });
  const selfWins = games.filter((game) => game.winner === "self").length;
  const opponentWins = games.filter((game) => game.winner === "opponent").length;
  return {
    id: `00000000-0000-4000-8000-${String(matchSeq).padStart(12, "0")}`,
    game: "riftbound",
    format: games.length > 1 ? "bo3" : "bo1",
    timeLimitSeconds: 3600,
    selfLegend: input.selfLegend ?? "Ahri, Nine-Tailed Fox",
    opponentLegend: input.opponentLegend ?? "Jinx, Loose Cannon",
    firstPlayer: games[0]?.firstPlayer ?? null,
    result: input.result,
    selfGamesWon: input.selfGamesWon ?? selfWins,
    opponentGamesWon: input.opponentGamesWon ?? opponentWins,
    startedAt: "2026-12-30T10:00:00.000Z",
    endedAt: "2026-12-30T10:40:00.000Z",
    overtimeSeconds: 0,
    games,
  };
}

test("o registo é ao nível da partida e mostra V-D-E com empates", () => {
  const stats = summarizePlayStats([
    savedMatch({ result: "win", games: [{ winner: "self" }] }),
    savedMatch({ result: "loss", games: [{ winner: "opponent" }] }),
    savedMatch({ result: "loss", games: [{ winner: "opponent" }] }),
    savedMatch({ result: "draw", games: [{ winner: null }] }),
  ]);
  assert.equal(stats.record.wins, 1);
  assert.equal(stats.record.losses, 2);
  assert.equal(stats.record.draws, 1);
  assert.equal(stats.record.matches, 4);
  assert.equal(formatRecord(stats.record), "1-2-1");
});

test("o winrate ignora empates e fica vazio sem partidas decididas", () => {
  assert.equal(decidedWinRate(1, 2), 1 / 3);
  assert.equal(formatWinRate(null), "—");

  const withDraws = summarizePlayStats([
    savedMatch({ result: "win", games: [{ winner: "self" }] }),
    savedMatch({ result: "loss", games: [{ winner: "opponent" }] }),
    savedMatch({ result: "draw", games: [{ winner: null }] }),
  ]);
  assert.equal(withDraws.record.winRate, 0.5);

  const onlyDraws = summarizePlayStats([
    savedMatch({ result: "draw", games: [{ winner: null }] }),
    savedMatch({ result: "draw", games: [{ winner: null }] }),
  ]);
  assert.equal(onlyDraws.record.winRate, null);
  assert.equal(formatWinRate(onlyDraws.record.winRate), "—");
});

test("os battlefields contam cada jogo da Bo3, não o resultado da partida", () => {
  const stats = summarizePlayStats([
    savedMatch({
      result: "win",
      selfGamesWon: 2,
      opponentGamesWon: 1,
      games: [
        {
          winner: "self",
          firstPlayer: "self",
          selfBattlefields: ["Bandle Tree"],
          opponentBattlefields: ["Baron Pit"],
        },
        {
          winner: "opponent",
          firstPlayer: "opponent",
          selfBattlefields: ["Grove of the God-Willow"],
          opponentBattlefields: ["Zaun Warrens"],
        },
        {
          winner: "self",
          firstPlayer: "self",
          selfBattlefields: ["Bandle Tree"],
          opponentBattlefields: ["Baron Pit"],
        },
      ],
    }),
  ]);

  const bandleFirst = stats.ownBattlefieldsFirst.find(
    (row) => row.key === "Bandle Tree",
  );
  const groveSecond = stats.ownBattlefieldsSecond.find(
    (row) => row.key === "Grove of the God-Willow",
  );
  assert.equal(bandleFirst?.games, 2);
  assert.equal(bandleFirst?.wins, 2);
  assert.equal(bandleFirst?.losses, 0);
  assert.equal(groveSecond?.games, 1);
  assert.equal(groveSecond?.wins, 0);
  assert.equal(groveSecond?.losses, 1);

  const baron = stats.opponentBattlefields.find((row) => row.key === "Baron Pit");
  const zaun = stats.opponentBattlefields.find((row) => row.key === "Zaun Warrens");
  assert.equal(baron?.games, 2);
  assert.equal(baron?.wins, 2);
  assert.equal(zaun?.games, 1);
  assert.equal(zaun?.losses, 1);
});

test("primeiro e segundo ignoram jogos sem quem começou definido", () => {
  const stats = summarizePlayStats([
    savedMatch({
      result: "win",
      games: [{ winner: "self", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "loss",
      games: [{ winner: "opponent", firstPlayer: "opponent" }],
    }),
    savedMatch({
      result: "win",
      games: [{ winner: "self", firstPlayer: null }],
    }),
    savedMatch({
      result: "draw",
      games: [{ winner: null, firstPlayer: null }],
    }),
  ]);

  assert.equal(stats.firstSecond.first.games, 1);
  assert.equal(stats.firstSecond.first.wins, 1);
  assert.equal(stats.firstSecond.second.games, 1);
  assert.equal(stats.firstSecond.second.losses, 1);
  assert.equal(stats.firstSecond.excludedUnsetGames, 2);
  assert.equal(
    stats.ownBattlefieldsFirst.some((row) => row.games > 0),
    true,
  );
  assert.equal(stats.ownBattlefieldsFirst[0]?.games, 1);
  assert.equal(stats.ownBattlefieldsSecond[0]?.games, 1);
});

test("melhor e pior só usam linhas com pelo menos 3 jogos ou partidas", () => {
  const twoGames = summarizePlayStats([
    savedMatch({
      result: "win",
      opponentLegend: "Jinx, Loose Cannon",
      games: [
        { winner: "self", firstPlayer: "self", selfBattlefields: ["Bandle Tree"] },
      ],
    }),
    savedMatch({
      result: "win",
      opponentLegend: "Jinx, Loose Cannon",
      games: [
        { winner: "self", firstPlayer: "self", selfBattlefields: ["Bandle Tree"] },
      ],
    }),
  ]);
  assert.equal(twoGames.bestMatchup, null);
  assert.equal(twoGames.worstMatchup, null);
  assert.equal(twoGames.bestOwnBattlefieldFirst, null);
  assert.equal(twoGames.legendMatchups[0]?.matches, 2);
  assert.equal(twoGames.ownBattlefieldsFirst[0]?.games, 2);

  const ranked = summarizePlayStats([
    savedMatch({
      result: "win",
      opponentLegend: "Jinx, Loose Cannon",
      games: [{ winner: "self", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "win",
      opponentLegend: "Jinx, Loose Cannon",
      games: [{ winner: "self", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "win",
      opponentLegend: "Jinx, Loose Cannon",
      games: [{ winner: "self", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "loss",
      opponentLegend: "Sett, The Boss",
      games: [{ winner: "opponent", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "loss",
      opponentLegend: "Sett, The Boss",
      games: [{ winner: "opponent", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "loss",
      opponentLegend: "Sett, The Boss",
      games: [{ winner: "opponent", firstPlayer: "self" }],
    }),
    savedMatch({
      result: "win",
      opponentLegend: "Darius, Hand of Noxus",
      games: [{ winner: "self", firstPlayer: "self" }],
    }),
  ]);

  assert.equal(ranked.bestMatchup?.key, "Jinx, Loose Cannon");
  assert.equal(ranked.worstMatchup?.key, "Sett, The Boss");
  assert.equal(
    ranked.legendMatchups.some((row) => row.key === "Darius, Hand of Noxus"),
    true,
  );
  assert.equal(ranked.bestOwnBattlefieldFirst?.key, "Bandle Tree");
  assert.equal(ranked.ownBattlefieldsFirst[0]?.games, 7);
});

test("o filtro de legend recorta o ecrã e mantém a legend mais enfrentada", () => {
  const matches = [
    savedMatch({
      result: "win",
      selfLegend: "Ahri, Nine-Tailed Fox",
      opponentLegend: "Jinx, Loose Cannon",
      games: [
        {
          winner: "self",
          points: [{ side: "self", method: "hold" }],
        },
      ],
    }),
    savedMatch({
      result: "loss",
      selfLegend: "Ahri, Nine-Tailed Fox",
      opponentLegend: "Sett, The Boss",
      games: [
        {
          winner: "opponent",
          points: [{ side: "opponent", method: "conquer" }],
        },
      ],
    }),
    savedMatch({
      result: "win",
      selfLegend: "Yasuo, Unforgiven",
      opponentLegend: "Jinx, Loose Cannon",
      games: [
        {
          winner: "self",
          points: [
            { side: "self", method: "ability" },
            { side: "self", method: "ability" },
          ],
        },
      ],
    }),
  ];

  const all = summarizePlayStats(matches);
  assert.equal(all.selectedLegend, null);
  assert.deepEqual(all.playedLegends, [
    "Ahri, Nine-Tailed Fox",
    "Yasuo, Unforgiven",
  ]);
  assert.equal(all.record.matches, 3);
  assert.equal(all.mostPlayedLegend?.key, "Ahri, Nine-Tailed Fox");
  assert.equal(all.mostPlayedAgainst?.key, "Jinx, Loose Cannon");

  const ahri = summarizePlayStats(matches, {
    selfLegend: "Ahri, Nine-Tailed Fox",
  });
  assert.equal(ahri.selectedLegend, "Ahri, Nine-Tailed Fox");
  assert.equal(ahri.record.matches, 2);
  assert.equal(formatRecord(ahri.record), "1-1-0");
  assert.equal(ahri.mostPlayedLegend, null);
  assert.equal(ahri.mostPlayedAgainst?.key, "Jinx, Loose Cannon");
  assert.equal(ahri.pointsByMethod.self.hold, 1);
  assert.equal(ahri.pointsByMethod.self.ability, 0);
  assert.deepEqual(ahri.playedLegends, all.playedLegends);
});

test("os pontos destacam o tipo mais marcado e as percentagens", () => {
  const stats = summarizePlayStats([
    savedMatch({
      result: "win",
      games: [
        {
          winner: "self",
          points: [
            { side: "self", method: "hold" },
            { side: "self", method: "hold" },
            { side: "self", method: "hold" },
            { side: "self", method: "conquer" },
            { side: "self", method: "ability" },
            { side: "opponent", method: "conquer" },
            { side: "opponent", method: "conquer" },
          ],
        },
      ],
    }),
  ]);

  assert.deepEqual(stats.mostScoredMethods, ["hold"]);
  assert.equal(stats.pointsByMethod.self.hold, 3);
  assert.equal(stats.pointsByMethod.self.conquer, 1);
  assert.equal(stats.pointsByMethod.self.ability, 1);
  assert.equal(stats.selfPointShares.hold, 0.6);
  assert.equal(stats.selfPointShares.conquer, 0.2);
  assert.equal(stats.selfPointShares.ability, 0.2);
  assert.equal(stats.pointsByMethod.opponent.conquer, 2);

  const empty = summarizePlayStats([]);
  assert.deepEqual(empty.mostScoredMethods, []);
  assert.equal(empty.selfPointShares.hold, null);
});
