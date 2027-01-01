import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampTimeLimitSeconds,
  formatPlayClock,
  snapshotPlayClock,
} from "../src/lib/play/clock";
import { matchAfterLeaveAction } from "../src/lib/play/leave";
import {
  acceptAgreedDraw,
  canUndoSide,
  concedeGame,
  createMatch,
  currentGame,
  declineAgreedDraw,
  endGameAfterTime,
  gamesWon,
  requestAgreedDraw,
  resolveConquerFinalPoint,
  scoreGame,
  scorePoint,
  startNextGame,
  undoLastPoint,
  undoSideAction,
} from "../src/lib/play/match";
import { toSavedPlayMatch } from "../src/lib/play/serialize";
import { summarizePlayStats } from "../src/lib/play/stats";
import {
  parseRoundMinutesInput,
  sanitizeRoundMinutesInput,
} from "../src/lib/play/time-limit";
import { DEFAULT_PLAY_FORMAT } from "../src/lib/play/types";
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
  method: "hold" | "conquer" | "ability" = "hold",
) {
  let next = match;
  for (let i = 0; i < count; i += 1) {
    next = scorePoint(next, side, method, 1_000 + i);
  }
  return next;
}

function winGame(
  match: ReturnType<typeof createMatch>,
  side: "self" | "opponent",
) {
  return scoreMany(match, side, 8, "hold");
}

function startBo3Game2(match: ReturnType<typeof createMatch>) {
  return startNextGame(match, {
    firstPlayer: "opponent",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
  });
}

test("a configuração nova começa em Best of 3", () => {
  assert.equal(DEFAULT_PLAY_FORMAT, "bo3");
});

test("uma partida nova exige exactamente um battlefield por jogador", () => {
  assert.throws(
    () =>
      createMatch({
        ...baseSetup(),
        selfBattlefields: [],
        opponentBattlefields: ["Baron Pit"],
      }),
    /Cada jogador escolhe um battlefield/,
  );
  assert.throws(
    () =>
      createMatch({
        ...baseSetup(),
        selfBattlefields: ["Bandle Tree", "Baron Pit"],
      }),
    /Cada jogador escolhe um battlefield/,
  );
  const match = createMatch(baseSetup(), { startedAt: 0 });
  assert.deepEqual(currentGame(match).selfBattlefields, ["Bandle Tree"]);
  assert.deepEqual(currentGame(match).opponentBattlefields, ["Baron Pit"]);
});

test("o mesmo battlefield pode voltar a ser escolhido no jogo seguinte", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { startedAt: 0 },
  );
  match = winGame(match, "self");
  match = startNextGame(match, {
    firstPlayer: "opponent",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
  });
  assert.equal(match.phase, "playing");
  assert.deepEqual(currentGame(match).selfBattlefields, ["Bandle Tree"]);
  assert.deepEqual(currentGame(match).opponentBattlefields, ["Baron Pit"]);
});

test("partidas antigas com até 3 battlefields continuam a validar", () => {
  let match = createMatch(baseSetup(), {
    id: "77777777-7777-4777-8777-777777777777",
    startedAt: 0,
  });
  match = scoreMany(match, "self", 8, "hold");
  const saved = toSavedPlayMatch(match, 10_000);
  saved.games[0] = {
    ...saved.games[0]!,
    selfBattlefields: ["Bandle Tree", "Baron Pit", "Brush"],
    opponentBattlefields: ["Altar of Blood", "Black Market", "Cosmic Vista"],
  };
  const parsed = parseSavedPlayMatch(saved);
  assert.equal(parsed.games[0]?.selfBattlefields.length, 3);
  assert.equal(parsed.games[0]?.opponentBattlefields.length, 3);
});

test("cada lado só anula o próprio último ponto", () => {
  let match = createMatch(baseSetup(), { startedAt: 0 });
  match = scorePoint(match, "self", "hold", 10);
  assert.equal(canUndoSide(match, "self"), true);
  assert.equal(canUndoSide(match, "opponent"), false);
  const blocked = undoSideAction(match, "opponent");
  assert.deepEqual(scoreGame(currentGame(blocked)), { self: 1, opponent: 0 });

  match = scorePoint(match, "opponent", "ability", 11);
  assert.equal(canUndoSide(match, "self"), false);
  assert.equal(canUndoSide(match, "opponent"), true);
  match = undoSideAction(match, "self");
  assert.deepEqual(scoreGame(currentGame(match)), { self: 1, opponent: 1 });
  match = undoSideAction(match, "opponent");
  assert.deepEqual(scoreGame(currentGame(match)), { self: 1, opponent: 0 });
});

test("Anular só cancela a pergunta de Conquer ou o pedido de empate desse lado", () => {
  let match = createMatch(baseSetup(), { startedAt: 0 });
  match = scoreMany(match, "self", 7, "hold");
  match = scorePoint(match, "self", "conquer", 20);
  assert.equal(currentGame(match).pendingConquer, "self");
  assert.equal(canUndoSide(match, "self"), true);
  assert.equal(canUndoSide(match, "opponent"), false);
  match = undoSideAction(match, "opponent");
  assert.equal(currentGame(match).pendingConquer, "self");
  match = undoSideAction(match, "self");
  assert.equal(currentGame(match).pendingConquer, null);
  assert.deepEqual(scoreGame(currentGame(match)), { self: 7, opponent: 0 });

  match = requestAgreedDraw(match, "opponent");
  assert.equal(canUndoSide(match, "opponent"), true);
  assert.equal(canUndoSide(match, "self"), false);
  match = undoSideAction(match, "self");
  assert.equal(match.drawRequestedBy, "opponent");
  match = undoSideAction(match, "opponent");
  assert.equal(match.drawRequestedBy, null);
});

test("pausar mantém a partida; abandonar descarta-a", () => {
  const match = createMatch(baseSetup(), { startedAt: 0 });
  assert.equal(matchAfterLeaveAction(match, "pause"), match);
  assert.equal(matchAfterLeaveAction(match, "abandon"), null);

  const finished = scoreMany(match, "self", 8, "hold");
  assert.equal(finished.phase, "finished");
  assert.equal(matchAfterLeaveAction(finished, "abandon"), finished);
});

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
  match = winGame(match, "opponent");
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
  match = winGame(match, "self");
  assert.equal(match.phase, "between_games");
  match = startBo3Game2(match);
  match = winGame(match, "self");
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "win");
  assert.deepEqual(gamesWon(match), { self: 2, opponent: 0 });
});

test("Hold e Ability aos 7 marcam o 8.º ponto; Conquer pergunta pelos dois battlefields", () => {
  let match = createMatch(baseSetup(), { startedAt: 0 });
  match = scoreMany(match, "self", 7, "hold");
  const pending = scorePoint(match, "self", "conquer", 20);
  assert.equal(pending.phase, "playing");
  assert.equal(currentGame(pending).pendingConquer, "self");
  assert.deepEqual(scoreGame(currentGame(pending)), { self: 7, opponent: 0 });

  const declined = resolveConquerFinalPoint(pending, false, 21);
  assert.equal(declined.phase, "playing");
  assert.equal(currentGame(declined).pendingConquer, null);
  assert.deepEqual(scoreGame(currentGame(declined)), { self: 7, opponent: 0 });
  assert.equal(currentGame(declined).points.length, 7);

  const askedAgain = scorePoint(declined, "self", "conquer", 22);
  const undoneQuestion = undoLastPoint(askedAgain);
  assert.equal(currentGame(undoneQuestion).pendingConquer, null);
  assert.deepEqual(scoreGame(currentGame(undoneQuestion)), { self: 7, opponent: 0 });

  const confirmed = resolveConquerFinalPoint(askedAgain, true, 23);
  assert.equal(confirmed.phase, "finished");
  assert.equal(confirmed.result, "win");
  assert.deepEqual(scoreGame(currentGame(confirmed)), { self: 8, opponent: 0 });
  const undoneWin = undoLastPoint(confirmed);
  assert.equal(undoneWin.phase, "playing");
  assert.deepEqual(scoreGame(currentGame(undoneWin)), { self: 7, opponent: 0 });
});

test("depois do tempo, vantagem de 2 fecha o jogo e vantagem de 1 é empate", () => {
  let lead = createMatch(baseSetup(), {
    id: "11111111-1111-4111-8111-111111111111",
    startedAt: 0,
  });
  lead = scoreMany(lead, "self", 4, "hold");
  lead = scoreMany(lead, "opponent", 2, "ability");
  assert.equal(endGameAfterTime(lead, 10, false).phase, "playing");
  lead = scorePoint(lead, "self", "hold", 3_600_100);
  assert.deepEqual(scoreGame(currentGame(lead)), { self: 5, opponent: 2 });
  lead = endGameAfterTime(lead, 3_600_200, true);
  assert.equal(lead.phase, "finished");
  assert.equal(lead.result, "win");
  assert.equal(currentGame(lead).winner, "self");
  assert.equal(currentGame(lead).endReason, "time");
  const savedLead = parseSavedPlayMatch(toSavedPlayMatch(lead, 3_600_200));
  assert.equal(savedLead.result, "win");
  assert.equal(savedLead.games[0]?.selfScore, 5);

  let close = createMatch(baseSetup(), {
    id: "22222222-2222-4222-8222-222222222222",
    startedAt: 0,
  });
  close = scoreMany(close, "self", 4, "hold");
  close = scoreMany(close, "opponent", 3, "ability");
  close = endGameAfterTime(close, 3_600_200, true);
  assert.equal(close.phase, "finished");
  assert.equal(close.result, "draw");
  assert.equal(currentGame(close).drawn, true);
  assert.equal(currentGame(close).winner, null);
  const savedClose = parseSavedPlayMatch(toSavedPlayMatch(close, 3_600_200));
  assert.equal(savedClose.result, "draw");
});

test("o empate combinado precisa de pedido e aceitação, mesmo antes do tempo", () => {
  let match = createMatch(baseSetup(), {
    id: "33333333-3333-4333-8333-333333333333",
    startedAt: 0,
  });
  match = scorePoint(match, "self", "hold", 10);
  match = requestAgreedDraw(match, "self");
  assert.equal(match.drawRequestedBy, "self");
  match = declineAgreedDraw(match);
  assert.equal(match.phase, "playing");
  assert.equal(match.drawRequestedBy, null);
  match = requestAgreedDraw(match, "opponent");
  match = acceptAgreedDraw(match, 20);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "draw");
  assert.equal(currentGame(match).drawn, true);
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 20));
  assert.equal(saved.result, "draw");
  const reopened = undoLastPoint(match);
  assert.equal(reopened.phase, "playing");
  assert.equal(currentGame(reopened).drawn, false);
  assert.deepEqual(scoreGame(currentGame(reopened)), { self: 1, opponent: 0 });
});

test("Best of 3: vitória no jogo 1 e empate no jogo 2 fecha a partida", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { id: "44444444-4444-4444-8444-444444444444", startedAt: 0 },
  );
  match = winGame(match, "self");
  match = startBo3Game2(match);
  match = requestAgreedDraw(match, "self");
  match = acceptAgreedDraw(match, 40);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "win");
  assert.equal(match.games.length, 2);
  assert.deepEqual(gamesWon(match), { self: 1, opponent: 0 });
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 40));
  assert.equal(saved.result, "win");
  assert.equal(saved.games[1]?.winner, null);
});

test("Best of 3: 1–1 e empate no jogo 3 é empate da partida", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { id: "55555555-5555-4555-8555-555555555555", startedAt: 0 },
  );
  match = winGame(match, "self");
  match = startBo3Game2(match);
  match = winGame(match, "opponent");
  match = startNextGame(match, {
    firstPlayer: "self",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
  });
  match = endGameAfterTime(match, 3_600_000, true);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "draw");
  assert.deepEqual(gamesWon(match), { self: 1, opponent: 1 });
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 3_600_000));
  assert.equal(saved.result, "draw");
});

test("Best of 3: empate no primeiro jogo com 0–0 é empate da partida", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { id: "66666666-6666-4666-8666-666666666666", startedAt: 0 },
  );
  match = requestAgreedDraw(match, "opponent");
  match = acceptAgreedDraw(match, 15);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "draw");
  assert.equal(match.games.length, 1);
  assert.deepEqual(gamesWon(match), { self: 0, opponent: 0 });
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 15));
  assert.equal(saved.result, "draw");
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

test("o campo de minutos pode ficar vazio e voltar a 60 sem 060", () => {
  let value = "60";
  value = sanitizeRoundMinutesInput("");
  assert.equal(value, "");
  const empty = parseRoundMinutesInput(value);
  assert.equal(empty.ok, true);
  if (empty.ok) {
    assert.equal(empty.minutes, 0);
    assert.equal(empty.timeLimitSeconds, 0);
  }
  value = sanitizeRoundMinutesInput(`${value}6`);
  assert.equal(value, "6");
  value = sanitizeRoundMinutesInput(`${value}0`);
  assert.equal(value, "60");
  const parsed = parseRoundMinutesInput(value);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.minutes, 60);
    assert.equal(parsed.timeLimitSeconds, 3600);
  }
});

test("o tempo por ronda aceita vazio, 0 e 5 a 180, e recusa 1 a 4", () => {
  const zero = parseRoundMinutesInput("0");
  assert.equal(zero.ok, true);
  if (zero.ok) {
    assert.equal(zero.timeLimitSeconds, 0);
  }
  const five = parseRoundMinutesInput("5");
  assert.equal(five.ok, true);
  if (five.ok) {
    assert.equal(five.timeLimitSeconds, 300);
  }
  assert.equal(parseRoundMinutesInput("180").ok, true);
  const blank = parseRoundMinutesInput("");
  assert.equal(blank.ok, true);
  if (blank.ok) {
    assert.equal(blank.timeLimitSeconds, 0);
  }
  assert.equal(parseRoundMinutesInput("   ").ok, true);
  assert.equal(parseRoundMinutesInput("1").ok, false);
  assert.equal(parseRoundMinutesInput("2").ok, false);
  assert.equal(parseRoundMinutesInput("3").ok, false);
  assert.equal(parseRoundMinutesInput("4").ok, false);
  assert.equal(parseRoundMinutesInput("181").ok, false);
});

test("tempo 0 cria partida sem relógio e não a faz expirar", () => {
  assert.equal(clampTimeLimitSeconds(0), 0);
  assert.equal(clampTimeLimitSeconds(3600), 3600);
  const match = createMatch(
    { ...baseSetup(), timeLimitSeconds: 0 },
    { id: "88888888-8888-4888-8888-888888888888", startedAt: 0 },
  );
  assert.equal(match.timeLimitSeconds, 0);
  const clock = snapshotPlayClock(match.startedAt, match.timeLimitSeconds, 10_000_000);
  assert.equal(clock.expired, false);
  assert.equal(clock.overtimeSeconds, 0);
  assert.equal(clock.label, "");
  const stillPlaying = endGameAfterTime(match, 10_000_000, true);
  assert.equal(stillPlaying.phase, "playing");
  assert.equal(currentGame(stillPlaying).endReason, null);
});

test("partidas guardadas com 0 segundos e com o tempo antigo continuam a validar", () => {
  let untimed = createMatch(
    { ...baseSetup(), timeLimitSeconds: 0 },
    { id: "99999999-9999-4999-8999-999999999999", startedAt: 0 },
  );
  untimed = scoreMany(untimed, "self", 8, "hold");
  const savedUntimed = parseSavedPlayMatch(toSavedPlayMatch(untimed, 12_000));
  assert.equal(savedUntimed.timeLimitSeconds, 0);
  assert.equal(savedUntimed.overtimeSeconds, 0);
  assert.equal(savedUntimed.result, "win");

  let timed = createMatch(baseSetup(), {
    id: "11111111-1111-4111-8111-111111111111",
    startedAt: 0,
  });
  timed = scoreMany(timed, "self", 8, "hold");
  const savedTimed = parseSavedPlayMatch(toSavedPlayMatch(timed, 10_000));
  assert.equal(savedTimed.timeLimitSeconds, 3600);
});

test("conceder o jogo dá a vitória ao adversário e pode seguir para o jogo seguinte", () => {
  let match = createMatch(
    { ...baseSetup(), format: "bo3" },
    { id: "22222222-2222-4222-8222-222222222222", startedAt: 0 },
  );
  match = scorePoint(match, "self", "hold", 10);
  match = scorePoint(match, "opponent", "conquer", 20);
  match = concedeGame(match, "self", 30);
  assert.equal(currentGame(match).winner, "opponent");
  assert.equal(currentGame(match).endReason, "concede");
  assert.equal(scoreGame(currentGame(match)).self, 1);
  assert.equal(scoreGame(currentGame(match)).opponent, 1);
  assert.equal(match.phase, "between_games");
  assert.equal(gamesWon(match).opponent, 1);

  const reopened = undoLastPoint(match);
  assert.equal(reopened.phase, "playing");
  assert.equal(currentGame(reopened).winner, null);
  assert.equal(currentGame(reopened).endReason, null);
  assert.equal(currentGame(reopened).points.length, 2);

  match = concedeGame(reopened, "opponent", 40);
  match = startNextGame(match, {
    firstPlayer: "self",
    selfBattlefields: ["Bandle Tree"],
    opponentBattlefields: ["Baron Pit"],
  });
  match = concedeGame(match, "opponent", 50);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "win");
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 60));
  assert.equal(saved.games[0]?.endReason, "concede");
  assert.equal(saved.games[1]?.endReason, "concede");
  assert.equal(saved.selfGamesWon, 2);
});

test("um jogo concedido valida mesmo sem chegar a 8 nem ter vantagem de 2", () => {
  let match = createMatch(baseSetup(), {
    id: "33333333-3333-4333-8333-333333333333",
    startedAt: 0,
  });
  match = scoreMany(match, "self", 3, "hold");
  match = concedeGame(match, "self", 40);
  assert.equal(match.phase, "finished");
  assert.equal(match.result, "loss");
  const saved = parseSavedPlayMatch(toSavedPlayMatch(match, 50));
  assert.equal(saved.games[0]?.winner, "opponent");
  assert.equal(saved.games[0]?.selfScore, 3);
  assert.equal(saved.games[0]?.opponentScore, 0);
  assert.equal(saved.games[0]?.endReason, "concede");
});

test("conceder fica bloqueado enquanto há pedido de empate ou pergunta de Conquer", () => {
  let match = createMatch(baseSetup(), {
    id: "44444444-4444-4444-8444-444444444444",
    startedAt: 0,
  });
  match = requestAgreedDraw(match, "self");
  const afterDrawRequest = concedeGame(match, "self", 10);
  assert.equal(afterDrawRequest.phase, "playing");
  assert.equal(currentGame(afterDrawRequest).winner, null);
  assert.equal(afterDrawRequest.drawRequestedBy, "self");

  match = declineAgreedDraw(match);
  match = scoreMany(match, "self", 7, "hold");
  match = scorePoint(match, "self", "conquer", 20);
  assert.equal(currentGame(match).pendingConquer, "self");
  const afterConquerQuestion = concedeGame(match, "self", 30);
  assert.equal(afterConquerQuestion.phase, "playing");
  assert.equal(currentGame(afterConquerQuestion).winner, null);
  assert.equal(currentGame(afterConquerQuestion).pendingConquer, "self");
});

test("partidas guardadas sem endReason continuam a validar", () => {
  let match = createMatch(baseSetup(), {
    id: "55555555-5555-4555-8555-555555555555",
    startedAt: 0,
  });
  match = scoreMany(match, "self", 8, "hold");
  const saved = toSavedPlayMatch(match, 10_000);
  const legacy = {
    ...saved,
    games: saved.games.map((game) => ({
      index: game.index,
      selfBattlefields: game.selfBattlefields,
      opponentBattlefields: game.opponentBattlefields,
      firstPlayer: game.firstPlayer,
      winner: game.winner,
      selfScore: game.selfScore,
      opponentScore: game.opponentScore,
      points: game.points,
    })),
  };
  const parsed = parseSavedPlayMatch(legacy);
  assert.equal(parsed.games[0]?.endReason, null);
  assert.equal(parsed.games[0]?.winner, "self");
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
  assert.equal(stats.record.winRate, 1);
  assert.equal(stats.legendMatchups[0]?.key, "Jinx, Loose Cannon");
  assert.equal(stats.ownBattlefieldsFirst[0]?.key, "Bandle Tree");
  assert.equal(stats.firstSecond.first.wins, 1);
  assert.equal(stats.pointsByMethod.self.hold, 8);
});
