"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  formatRecord,
  formatWinRate,
  gameResult,
  methodLabel,
  resultLabel,
  sideLabel,
  unsetFirstPlayerNote,
  type PlayBattlefieldRow,
  type PlayGameTally,
  type PlayNamedCount,
  type PlayRecord,
  type PlaySplitRow,
  type PlayStats,
} from "@/lib/play/stats";
import type { PlayMatchResult, PlayPointMethod, SavedPlayMatch } from "@/lib/play/types";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("pt-PT", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function ResultPill({ result }: { result: PlayMatchResult }) {
  return (
    <span className={`play-result-pill play-result-${result}`}>
      {resultLabel(result)}
    </span>
  );
}

function RecordWithRate({
  row,
}: {
  row: { wins: number; losses: number; draws: number; winRate: number | null };
}) {
  return (
    <span className="shrink-0 text-sm text-muted">
      {formatRecord(row)} · {formatWinRate(row.winRate)}
    </span>
  );
}

function EmptyNote({ children }: { children: string }) {
  return <p className="text-sm text-muted">{children}</p>;
}

function NamedCountCard({
  title,
  value,
}: {
  title: string;
  value: PlayNamedCount | null;
}) {
  return (
    <section className="card space-y-2">
      <h3 className="font-display">{title}</h3>
      {value ? (
        <>
          <p className="font-semibold">{value.key}</p>
          <p className="text-sm text-muted">
            {value.matches} {value.matches === 1 ? "partida" : "partidas"}
          </p>
        </>
      ) : (
        <EmptyNote>Ainda não há dados.</EmptyNote>
      )}
    </section>
  );
}

function CalloutPair({
  bestLabel,
  worstLabel,
  emptyHint,
  best,
  worst,
}: {
  bestLabel: string;
  worstLabel: string;
  emptyHint: string;
  best: { key: string; wins: number; losses: number; draws: number; winRate: number | null } | null;
  worst: { key: string; wins: number; losses: number; draws: number; winRate: number | null } | null;
}) {
  if (!best && !worst) {
    return <p className="text-sm text-muted">{emptyHint}</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {best ? (
        <div className="rounded-xl bg-brand-aquamarine/40 px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-teal">
            {bestLabel}
          </p>
          <p className="mt-1 font-semibold">{best.key}</p>
          <RecordWithRate row={best} />
        </div>
      ) : null}
      {worst ? (
        <div className="rounded-xl bg-brand-tangerine/20 px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-teal">
            {worstLabel}
          </p>
          <p className="mt-1 font-semibold">{worst.key}</p>
          <RecordWithRate row={worst} />
        </div>
      ) : null}
    </div>
  );
}

function MatchRanking({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: PlaySplitRow[];
  empty: string;
}) {
  return (
    <section className="card space-y-3">
      <h3 className="font-display">{title}</h3>
      {rows.length === 0 ? (
        <EmptyNote>{empty}</EmptyNote>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-baseline justify-between gap-3 text-sm"
            >
              <span className="min-w-0 break-words">{row.key}</span>
              <RecordWithRate row={row} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BattlefieldRanking({
  title,
  rows,
  best,
  worst,
}: {
  title: string;
  rows: PlayBattlefieldRow[];
  best: PlayBattlefieldRow | null;
  worst: PlayBattlefieldRow | null;
}) {
  return (
    <section className="card space-y-3">
      <h3 className="font-display">{title}</h3>
      <CalloutPair
        bestLabel="Melhor"
        worstLabel="Pior"
        emptyHint="Melhor e pior pedem pelo menos 3 jogos com resultado decidido."
        best={best}
        worst={worst}
      />
      {rows.length === 0 ? (
        <EmptyNote>Ainda não há dados.</EmptyNote>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-baseline justify-between gap-3 text-sm"
            >
              <span className="min-w-0 break-words">{row.key}</span>
              <RecordWithRate row={row} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FirstSecondRow({
  label,
  tally,
}: {
  label: string;
  tally: PlayGameTally;
}) {
  return (
    <li className="flex items-baseline justify-between gap-3 text-sm">
      <span>{label}</span>
      {tally.games === 0 ? (
        <span className="text-muted">—</span>
      ) : (
        <RecordWithRate row={tally} />
      )}
    </li>
  );
}

function PointShareRow({
  method,
  count,
  share,
  highlighted,
}: {
  method: PlayPointMethod;
  count: number;
  share: number | null;
  highlighted: boolean;
}) {
  const width = share === null ? 0 : Math.round(share * 100);
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className={highlighted ? "font-semibold" : undefined}>
          {methodLabel(method)}
          {highlighted ? " · o mais marcado" : ""}
        </span>
        <span className="text-muted">
          {count} · {formatWinRate(share)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-brand-teal/10">
        <div
          className={`h-full rounded-full ${
            highlighted ? "bg-brand-aquamarine" : "bg-brand-teal/50"
          }`}
          style={{ width: `${width}%` }}
        />
      </div>
    </li>
  );
}

export function PlayRecentMatches({ matches }: { matches: SavedPlayMatch[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section className="space-y-3">
      <h2 className="font-display">Partidas recentes</h2>
      {matches.length === 0 ? (
        <p className="text-sm text-muted">Ainda não há partidas guardadas.</p>
      ) : (
        <ul className="space-y-3">
          {matches.map((match) => {
            const open = openId === match.id;
            return (
              <li key={match.id} className="card space-y-2">
                <button
                  type="button"
                  className="flex w-full items-start justify-between gap-3 text-left"
                  onClick={() => setOpenId(open ? null : match.id)}
                  aria-expanded={open}
                >
                  <span className="min-w-0 space-y-1">
                    <ResultPill result={match.result} />
                    <span className="mt-1 block text-sm text-muted">
                      {match.selfLegend} vs {match.opponentLegend} ·{" "}
                      {match.selfGamesWon}–{match.opponentGamesWon}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {formatWhen(match.endedAt)}
                  </span>
                </button>
                {open ? (
                  <div className="space-y-3 border-t border-border pt-3 text-sm">
                    <p>
                      {match.format === "bo3" ? "Best of 3" : "Best of 1"} ·
                      Primeiro a jogar: {sideLabel(match.firstPlayer)}
                    </p>
                    {match.games.map((game) => (
                      <div key={game.index} className="space-y-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">
                          <span>
                            Jogo {game.index}: {game.selfScore}–{game.opponentScore}
                            {game.endReason === "concede" ? " · concedido" : ""}
                          </span>
                          <ResultPill result={gameResult(game.winner)} />
                        </p>
                        <p className="text-muted">
                          Battlefields: {game.selfBattlefields.join(", ")} vs{" "}
                          {game.opponentBattlefields.join(", ")}
                        </p>
                        <ol className="list-decimal space-y-1 pl-5">
                          {game.points.map((point) => (
                            <li key={`${game.index}-${point.seq}`}>
                              {sideLabel(point.side)} · {methodLabel(point.method)}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PlayLegendSelector({
  playedLegends,
  selectedLegend,
  onSelectLegend,
}: {
  playedLegends: string[];
  selectedLegend: string | null;
  onSelectLegend: (legend: string | null) => void;
}) {
  const headingId = useId();
  const valueId = useId();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const currentLabel = selectedLegend ?? "Todas";
  const options: Array<string | null> = [null, ...playedLegends];
  const selectedIndexRef = useRef(0);
  selectedIndexRef.current =
    selectedLegend === null
      ? 0
      : Math.max(0, playedLegends.indexOf(selectedLegend) + 1);

  function closeList(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function choose(legend: string | null) {
    onSelectLegend(legend);
    closeList(true);
  }

  function focusOption(index: number) {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="option"]',
    );
    if (!buttons || buttons.length === 0) {
      return;
    }
    const next = Math.max(0, Math.min(index, buttons.length - 1));
    buttons[next]?.focus();
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeList(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeList(true);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    focusOption(selectedIndexRef.current);
  }, [open]);

  return (
    <section className="space-y-2">
      <h2 id={headingId} className="font-display">
        Legend
      </h2>
      <div className="relative max-w-sm" ref={rootRef}>
        <button
          ref={triggerRef}
          type="button"
          className="play-legend-trigger"
          aria-labelledby={`${headingId} ${valueId}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          <span id={valueId} className="min-w-0 truncate">
            {currentLabel}
          </span>
          <ChevronDown
            size={18}
            aria-hidden
            className={`shrink-0 text-brand-teal transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
        {open ? (
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={headingId}
            className="play-legend-list"
            onKeyDown={(event) => {
              const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>(
                '[role="option"]',
              );
              if (!buttons || buttons.length === 0) {
                return;
              }
              const current = Array.from(buttons).indexOf(
                document.activeElement as HTMLButtonElement,
              );
              if (event.key === "ArrowDown") {
                event.preventDefault();
                focusOption(current < 0 ? 0 : current + 1);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                focusOption(current < 0 ? buttons.length - 1 : current - 1);
              } else if (event.key === "Home") {
                event.preventDefault();
                focusOption(0);
              } else if (event.key === "End") {
                event.preventDefault();
                focusOption(buttons.length - 1);
              }
            }}
          >
            {options.map((legend) => {
              const label = legend ?? "Todas";
              const selected = selectedLegend === legend;
              return (
                <li key={label} role="none">
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className="play-legend-option"
                    onClick={() => choose(legend)}
                  >
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export function PlayStatsPanel({
  stats,
  selectedLegend,
  onSelectLegend,
}: {
  stats: PlayStats;
  selectedLegend: string | null;
  onSelectLegend: (legend: string | null) => void;
}) {
  const unsetNote = unsetFirstPlayerNote(stats.firstSecond.excludedUnsetGames);
  const record: PlayRecord = stats.record;

  return (
    <div className="space-y-5">
      <PlayLegendSelector
        playedLegends={stats.playedLegends}
        selectedLegend={selectedLegend}
        onSelectLegend={onSelectLegend}
      />

      <section className="summary-teal-band">
        <p className="summary-label font-display">Registo</p>
        <p className="mt-2 flex flex-wrap items-baseline gap-3">
          <span className="font-hero text-brand-off-white">{formatRecord(record)}</span>
          <span className="text-sm text-brand-aquamarine">V-D-E</span>
        </p>
        <p className="mt-2 text-sm text-brand-aquamarine">
          {record.matches} {record.matches === 1 ? "partida" : "partidas"} · win rate{" "}
          {formatWinRate(record.winRate)}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {stats.mostPlayedLegend !== null || selectedLegend === null ? (
          <NamedCountCard title="Legend mais jogada" value={stats.mostPlayedLegend} />
        ) : null}
        <NamedCountCard
          title="Legend mais enfrentada"
          value={stats.mostPlayedAgainst}
        />
      </div>

      <section className="card space-y-3">
        <h3 className="font-display">Matchups de legend</h3>
        <CalloutPair
          bestLabel="Melhor matchup"
          worstLabel="Pior matchup"
          emptyHint="Melhor e pior pedem pelo menos 3 partidas com resultado decidido."
          best={stats.bestMatchup}
          worst={stats.worstMatchup}
        />
      </section>

      <MatchRanking
        title="Contra legends"
        rows={stats.legendMatchups}
        empty="Ainda não há dados."
      />

      <BattlefieldRanking
        title="Os teus battlefields a começar primeiro"
        rows={stats.ownBattlefieldsFirst}
        best={stats.bestOwnBattlefieldFirst}
        worst={stats.worstOwnBattlefieldFirst}
      />
      <BattlefieldRanking
        title="Os teus battlefields a começar em segundo"
        rows={stats.ownBattlefieldsSecond}
        best={stats.bestOwnBattlefieldSecond}
        worst={stats.worstOwnBattlefieldSecond}
      />
      <BattlefieldRanking
        title="Battlefields do adversário"
        rows={stats.opponentBattlefields}
        best={stats.bestOpponentBattlefield}
        worst={stats.worstOpponentBattlefield}
      />

      <section className="card space-y-3">
        <h3 className="font-display">Win Rate</h3>
        <ul className="space-y-2">
          <FirstSecondRow
            label="A começar primeiro"
            tally={stats.firstSecond.first}
          />
          <FirstSecondRow
            label="A começar em segundo"
            tally={stats.firstSecond.second}
          />
        </ul>
        {unsetNote ? <p className="text-sm text-muted">{unsetNote}</p> : null}
      </section>

      <section className="card space-y-3">
        <h3 className="font-display">Como marcas os pontos</h3>
        {stats.mostScoredMethods.length > 0 ? (
          <p className="text-sm">
            O tipo que mais marcas:{" "}
            <span className="font-semibold">
              {stats.mostScoredMethods.map(methodLabel).join(" e ")}
            </span>
          </p>
        ) : (
          <EmptyNote>Ainda não há pontos marcados.</EmptyNote>
        )}
        <ul className="space-y-3">
          {(["hold", "conquer", "ability"] as const).map((method) => (
            <PointShareRow
              key={method}
              method={method}
              count={stats.pointsByMethod.self[method]}
              share={stats.selfPointShares[method]}
              highlighted={stats.mostScoredMethods.includes(method)}
            />
          ))}
        </ul>
        <p className="text-sm text-muted">
          Adversário: Hold {stats.pointsByMethod.opponent.hold} · Conquer{" "}
          {stats.pointsByMethod.opponent.conquer} · Ability{" "}
          {stats.pointsByMethod.opponent.ability}
        </p>
      </section>
    </div>
  );
}
