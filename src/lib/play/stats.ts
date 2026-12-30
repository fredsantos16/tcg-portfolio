import type {
  PlayMatchResult,
  PlayPointMethod,
  PlaySide,
  SavedPlayMatch,
} from "@/lib/play/types";

/** Mínimo de jogos (ou partidas, nos cruzamentos de legend) para melhor/pior. */
export const PLAY_STATS_MIN_SAMPLE = 3;

export type PlayRecord = {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
};

export type PlaySplitRow = {
  key: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
};

export type PlayGameTally = {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
};

export type PlayBattlefieldRow = {
  key: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
};

export type PlayNamedCount = {
  key: string;
  matches: number;
};

export type PlayMethodTotals = Record<PlayPointMethod, number>;

export type PlayPointShares = {
  hold: number | null;
  conquer: number | null;
  ability: number | null;
};

export type PlayStatsOptions = {
  /** `null` ou omitido = Todas. Caso contrário, só partidas com essa legend. */
  selfLegend?: string | null;
};

export type PlayStats = {
  selectedLegend: string | null;
  playedLegends: string[];
  record: PlayRecord;
  mostPlayedLegend: PlayNamedCount | null;
  mostPlayedAgainst: PlayNamedCount | null;
  legendMatchups: PlaySplitRow[];
  bestMatchup: PlaySplitRow | null;
  worstMatchup: PlaySplitRow | null;
  ownBattlefieldsFirst: PlayBattlefieldRow[];
  ownBattlefieldsSecond: PlayBattlefieldRow[];
  opponentBattlefields: PlayBattlefieldRow[];
  bestOwnBattlefieldFirst: PlayBattlefieldRow | null;
  worstOwnBattlefieldFirst: PlayBattlefieldRow | null;
  bestOwnBattlefieldSecond: PlayBattlefieldRow | null;
  worstOwnBattlefieldSecond: PlayBattlefieldRow | null;
  bestOpponentBattlefield: PlayBattlefieldRow | null;
  worstOpponentBattlefield: PlayBattlefieldRow | null;
  firstSecond: {
    first: PlayGameTally;
    second: PlayGameTally;
    excludedUnsetGames: number;
  };
  pointsByMethod: {
    self: PlayMethodTotals;
    opponent: PlayMethodTotals;
  };
  selfPointShares: PlayPointShares;
  mostScoredMethods: PlayPointMethod[];
};

type Tally = {
  wins: number;
  losses: number;
  draws: number;
};

function emptyRecord(): PlayRecord {
  return { matches: 0, wins: 0, losses: 0, draws: 0, winRate: null };
}

function emptyGameTally(): PlayGameTally {
  return { games: 0, wins: 0, losses: 0, draws: 0, winRate: null };
}

function emptyMethods(): PlayMethodTotals {
  return { hold: 0, conquer: 0, ability: 0 };
}

/** Vitórias a dividir pelas partidas ou jogos decididos. Empates ficam de fora. */
export function decidedWinRate(wins: number, losses: number): number | null {
  const decided = wins + losses;
  if (decided === 0) {
    return null;
  }
  return wins / decided;
}

function addMatchResult(row: Tally & { matches: number }, result: PlayMatchResult) {
  row.matches += 1;
  if (result === "win") {
    row.wins += 1;
  } else if (result === "loss") {
    row.losses += 1;
  } else {
    row.draws += 1;
  }
}

function addGameResult(row: Tally & { games: number }, winner: PlaySide | null) {
  row.games += 1;
  if (winner === "self") {
    row.wins += 1;
  } else if (winner === "opponent") {
    row.losses += 1;
  } else {
    row.draws += 1;
  }
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    unique.push(trimmed);
  }
  return unique;
}

function bumpMatchSplit(
  map: Map<string, PlaySplitRow>,
  key: string,
  result: PlayMatchResult,
) {
  const trimmed = key.trim();
  if (!trimmed) {
    return;
  }
  const current = map.get(trimmed) ?? {
    key: trimmed,
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: null,
  };
  addMatchResult(current, result);
  map.set(trimmed, current);
}

function bumpGameSplit(
  map: Map<string, PlayBattlefieldRow>,
  key: string,
  winner: PlaySide | null,
) {
  const trimmed = key.trim();
  if (!trimmed) {
    return;
  }
  const current = map.get(trimmed) ?? {
    key: trimmed,
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: null,
  };
  addGameResult(current, winner);
  map.set(trimmed, current);
}

function compareWinRateDesc(
  a: { winRate: number | null; key: string },
  b: { winRate: number | null; key: string },
  aSample: number,
  bSample: number,
): number {
  if (a.winRate === null && b.winRate === null) {
    return bSample - aSample || a.key.localeCompare(b.key, "pt");
  }
  if (a.winRate === null) {
    return 1;
  }
  if (b.winRate === null) {
    return -1;
  }
  return (
    b.winRate - a.winRate || bSample - aSample || a.key.localeCompare(b.key, "pt")
  );
}

function finalizeMatchSplits(map: Map<string, PlaySplitRow>): PlaySplitRow[] {
  return [...map.values()]
    .map((row) => ({ ...row, winRate: decidedWinRate(row.wins, row.losses) }))
    .sort((a, b) => compareWinRateDesc(a, b, a.matches, b.matches));
}

function finalizeGameSplits(
  map: Map<string, PlayBattlefieldRow>,
): PlayBattlefieldRow[] {
  return [...map.values()]
    .map((row) => ({ ...row, winRate: decidedWinRate(row.wins, row.losses) }))
    .sort((a, b) => compareWinRateDesc(a, b, a.games, b.games));
}

function mostPlayed(map: Map<string, PlaySplitRow>): PlayNamedCount | null {
  let best: PlayNamedCount | null = null;
  for (const row of map.values()) {
    if (
      !best ||
      row.matches > best.matches ||
      (row.matches === best.matches && row.key.localeCompare(best.key, "pt") < 0)
    ) {
      best = { key: row.key, matches: row.matches };
    }
  }
  return best;
}

function eligibleMatchups(rows: PlaySplitRow[]): PlaySplitRow[] {
  return rows.filter(
    (row) => row.matches >= PLAY_STATS_MIN_SAMPLE && row.winRate !== null,
  );
}

function pickBestWorst(rows: PlaySplitRow[]): {
  best: PlaySplitRow | null;
  worst: PlaySplitRow | null;
} {
  const eligible = eligibleMatchups(rows);
  if (eligible.length === 0) {
    return { best: null, worst: null };
  }
  const ranked = [...eligible].sort((a, b) =>
    compareWinRateDesc(a, b, a.matches, b.matches),
  );
  const best = ranked[0] ?? null;
  const worst = ranked.length >= 2 ? (ranked[ranked.length - 1] ?? null) : null;
  return { best, worst };
}

function pickBattlefieldBestWorst(rows: PlayBattlefieldRow[]): {
  best: PlayBattlefieldRow | null;
  worst: PlayBattlefieldRow | null;
} {
  const eligible = rows.filter(
    (row) => row.games >= PLAY_STATS_MIN_SAMPLE && row.winRate !== null,
  );
  if (eligible.length === 0) {
    return { best: null, worst: null };
  }
  const ranked = [...eligible].sort((a, b) =>
    compareWinRateDesc(a, b, a.games, b.games),
  );
  const best = ranked[0] ?? null;
  const worst = ranked.length >= 2 ? (ranked[ranked.length - 1] ?? null) : null;
  return { best, worst };
}

function pointShares(totals: PlayMethodTotals): PlayPointShares {
  const total = totals.hold + totals.conquer + totals.ability;
  if (total === 0) {
    return { hold: null, conquer: null, ability: null };
  }
  return {
    hold: totals.hold / total,
    conquer: totals.conquer / total,
    ability: totals.ability / total,
  };
}

function mostScored(totals: PlayMethodTotals): PlayPointMethod[] {
  const max = Math.max(totals.hold, totals.conquer, totals.ability);
  if (max === 0) {
    return [];
  }
  return (["hold", "conquer", "ability"] as const).filter(
    (method) => totals[method] === max,
  );
}

function playedLegendNames(matches: SavedPlayMatch[]): string[] {
  return uniqueNames(matches.map((match) => match.selfLegend)).sort((a, b) =>
    a.localeCompare(b, "pt"),
  );
}

function filterMatches(
  matches: SavedPlayMatch[],
  selfLegend: string | null,
): SavedPlayMatch[] {
  if (!selfLegend) {
    return matches;
  }
  return matches.filter((match) => match.selfLegend.trim() === selfLegend);
}

export function summarizePlayStats(
  matches: SavedPlayMatch[],
  options: PlayStatsOptions = {},
): PlayStats {
  const selectedLegend = options.selfLegend?.trim() || null;
  const scoped = filterMatches(matches, selectedLegend);

  const record = emptyRecord();
  const vsSelfLegend = new Map<string, PlaySplitRow>();
  const vsOpponentLegend = new Map<string, PlaySplitRow>();
  const ownFirst = new Map<string, PlayBattlefieldRow>();
  const ownSecond = new Map<string, PlayBattlefieldRow>();
  const opponentBattlefields = new Map<string, PlayBattlefieldRow>();
  const first = emptyGameTally();
  const second = emptyGameTally();
  let excludedUnsetGames = 0;
  const pointsByMethod = { self: emptyMethods(), opponent: emptyMethods() };

  for (const match of scoped) {
    addMatchResult(record, match.result);
    bumpMatchSplit(vsSelfLegend, match.selfLegend, match.result);
    bumpMatchSplit(vsOpponentLegend, match.opponentLegend, match.result);

    for (const game of match.games) {
      for (const point of game.points) {
        pointsByMethod[point.side][point.method] += 1;
      }

      for (const name of uniqueNames(game.opponentBattlefields)) {
        bumpGameSplit(opponentBattlefields, name, game.winner);
      }

      if (game.firstPlayer === "self") {
        addGameResult(first, game.winner);
        for (const name of uniqueNames(game.selfBattlefields)) {
          bumpGameSplit(ownFirst, name, game.winner);
        }
      } else if (game.firstPlayer === "opponent") {
        addGameResult(second, game.winner);
        for (const name of uniqueNames(game.selfBattlefields)) {
          bumpGameSplit(ownSecond, name, game.winner);
        }
      } else {
        excludedUnsetGames += 1;
      }
    }
  }

  record.winRate = decidedWinRate(record.wins, record.losses);
  first.winRate = decidedWinRate(first.wins, first.losses);
  second.winRate = decidedWinRate(second.wins, second.losses);

  const legendMatchups = finalizeMatchSplits(vsOpponentLegend);
  const { best, worst } = pickBestWorst(legendMatchups);
  const ownBattlefieldsFirst = finalizeGameSplits(ownFirst);
  const ownBattlefieldsSecond = finalizeGameSplits(ownSecond);
  const opponentBattlefieldRows = finalizeGameSplits(opponentBattlefields);
  const ownFirstBestWorst = pickBattlefieldBestWorst(ownBattlefieldsFirst);
  const ownSecondBestWorst = pickBattlefieldBestWorst(ownBattlefieldsSecond);
  const opponentBestWorst = pickBattlefieldBestWorst(opponentBattlefieldRows);

  return {
    selectedLegend,
    playedLegends: playedLegendNames(matches),
    record,
    mostPlayedLegend: selectedLegend ? null : mostPlayed(vsSelfLegend),
    mostPlayedAgainst: mostPlayed(vsOpponentLegend),
    legendMatchups,
    bestMatchup: best,
    worstMatchup: worst,
    ownBattlefieldsFirst,
    ownBattlefieldsSecond,
    opponentBattlefields: opponentBattlefieldRows,
    bestOwnBattlefieldFirst: ownFirstBestWorst.best,
    worstOwnBattlefieldFirst: ownFirstBestWorst.worst,
    bestOwnBattlefieldSecond: ownSecondBestWorst.best,
    worstOwnBattlefieldSecond: ownSecondBestWorst.worst,
    bestOpponentBattlefield: opponentBestWorst.best,
    worstOpponentBattlefield: opponentBestWorst.worst,
    firstSecond: {
      first,
      second,
      excludedUnsetGames,
    },
    pointsByMethod,
    selfPointShares: pointShares(pointsByMethod.self),
    mostScoredMethods: mostScored(pointsByMethod.self),
  };
}

export function formatWinRate(rate: number | null): string {
  if (rate === null) {
    return "—";
  }
  return `${Math.round(rate * 100)}%`;
}

export function formatRecord(row: {
  wins: number;
  losses: number;
  draws: number;
}): string {
  return `${row.wins}-${row.losses}-${row.draws}`;
}

export function resultLabel(result: PlayMatchResult): string {
  if (result === "win") {
    return "Vitória";
  }
  if (result === "loss") {
    return "Derrota";
  }
  return "Empate";
}

export function gameResult(winner: PlaySide | null): PlayMatchResult {
  if (winner === "self") {
    return "win";
  }
  if (winner === "opponent") {
    return "loss";
  }
  return "draw";
}

export function sideLabel(side: PlaySide | null): string {
  if (side === "self") {
    return "Tu";
  }
  if (side === "opponent") {
    return "Adversário";
  }
  return "Não definido";
}

export function methodLabel(method: PlayPointMethod): string {
  if (method === "hold") {
    return "Hold";
  }
  if (method === "conquer") {
    return "Conquer";
  }
  return "Ability";
}

export function methodMark(method: PlayPointMethod): "H" | "C" | "A" {
  if (method === "hold") {
    return "H";
  }
  if (method === "conquer") {
    return "C";
  }
  return "A";
}

export function unsetFirstPlayerNote(count: number): string | null {
  if (count <= 0) {
    return null;
  }
  if (count === 1) {
    return "1 jogo ficou de fora porque quem começou não estava definido.";
  }
  return `${count} jogos ficaram de fora porque quem começou não estava definido.`;
}
