import type {
  PlayMatchResult,
  PlayPointMethod,
  PlaySide,
  SavedPlayMatch,
} from "@/lib/play/types";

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

export type PlayFirstPlayerRow = {
  key: "self" | "opponent" | "unset";
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
};

export type PlayMethodTotals = Record<PlayPointMethod, number>;

export type PlayStats = {
  record: PlayRecord;
  vsOpponentLegend: PlaySplitRow[];
  vsSelfLegend: PlaySplitRow[];
  vsOpponentBattlefield: PlaySplitRow[];
  vsSelfBattlefield: PlaySplitRow[];
  firstPlayer: PlayFirstPlayerRow[];
  pointsByMethod: {
    self: PlayMethodTotals;
    opponent: PlayMethodTotals;
  };
};

function emptyRecord(): PlayRecord {
  return { matches: 0, wins: 0, losses: 0, draws: 0, winRate: null };
}

function winRate(wins: number, matches: number): number | null {
  if (matches === 0) {
    return null;
  }
  return wins / matches;
}

function addResult(
  row: { matches: number; wins: number; losses: number; draws: number },
  result: PlayMatchResult,
) {
  row.matches += 1;
  if (result === "win") {
    row.wins += 1;
  } else if (result === "loss") {
    row.losses += 1;
  } else {
    row.draws += 1;
  }
}

function bumpSplit(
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
  addResult(current, result);
  map.set(trimmed, current);
}

function finalizeSplits(map: Map<string, PlaySplitRow>): PlaySplitRow[] {
  return [...map.values()]
    .map((row) => ({ ...row, winRate: winRate(row.wins, row.matches) }))
    .sort((a, b) => b.matches - a.matches || a.key.localeCompare(b.key, "en"));
}

function emptyMethods(): PlayMethodTotals {
  return { hold: 0, conquer: 0, ability: 0 };
}

export function summarizePlayStats(matches: SavedPlayMatch[]): PlayStats {
  const record = emptyRecord();
  const vsOpponentLegend = new Map<string, PlaySplitRow>();
  const vsSelfLegend = new Map<string, PlaySplitRow>();
  const vsOpponentBattlefield = new Map<string, PlaySplitRow>();
  const vsSelfBattlefield = new Map<string, PlaySplitRow>();
  const firstPlayerMap: Record<PlayFirstPlayerRow["key"], PlayFirstPlayerRow> = {
    self: {
      key: "self",
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winRate: null,
    },
    opponent: {
      key: "opponent",
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winRate: null,
    },
    unset: {
      key: "unset",
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      winRate: null,
    },
  };
  const pointsByMethod = { self: emptyMethods(), opponent: emptyMethods() };

  for (const match of matches) {
    addResult(record, match.result);
    bumpSplit(vsOpponentLegend, match.opponentLegend, match.result);
    bumpSplit(vsSelfLegend, match.selfLegend, match.result);

    const firstGame = match.games[0];
    const firstKey: PlayFirstPlayerRow["key"] = firstGame?.firstPlayer ?? "unset";
    addResult(firstPlayerMap[firstKey], match.result);

    const selfBattlefields = new Set<string>();
    const opponentBattlefields = new Set<string>();
    for (const game of match.games) {
      for (const name of game.selfBattlefields) {
        selfBattlefields.add(name);
      }
      for (const name of game.opponentBattlefields) {
        opponentBattlefields.add(name);
      }
      for (const point of game.points) {
        pointsByMethod[point.side][point.method] += 1;
      }
    }
    for (const name of selfBattlefields) {
      bumpSplit(vsSelfBattlefield, name, match.result);
    }
    for (const name of opponentBattlefields) {
      bumpSplit(vsOpponentBattlefield, name, match.result);
    }
  }

  record.winRate = winRate(record.wins, record.matches);

  const firstPlayer = (["self", "opponent", "unset"] as const).map((key) => ({
    ...firstPlayerMap[key],
    winRate: winRate(firstPlayerMap[key].wins, firstPlayerMap[key].matches),
  }));

  return {
    record,
    vsOpponentLegend: finalizeSplits(vsOpponentLegend),
    vsSelfLegend: finalizeSplits(vsSelfLegend),
    vsOpponentBattlefield: finalizeSplits(vsOpponentBattlefield),
    vsSelfBattlefield: finalizeSplits(vsSelfBattlefield),
    firstPlayer,
    pointsByMethod,
  };
}

export function formatWinRate(rate: number | null): string {
  if (rate === null) {
    return "—";
  }
  return `${Math.round(rate * 100)}%`;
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
