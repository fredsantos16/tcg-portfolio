"use client";

import { useState } from "react";
import {
  formatWinRate,
  methodLabel,
  resultLabel,
  sideLabel,
  type PlayStats,
} from "@/lib/play/stats";
import type { SavedPlayMatch } from "@/lib/play/types";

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

function SplitTable({
  title,
  rows,
}: {
  title: string;
  rows: PlayStats["vsOpponentLegend"];
}) {
  if (rows.length === 0) {
    return (
      <section className="card space-y-2">
        <h3 className="font-display">{title}</h3>
        <p className="text-sm text-muted">Ainda não há dados.</p>
      </section>
    );
  }
  return (
    <section className="card space-y-3">
      <h3 className="font-display">{title}</h3>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex items-baseline justify-between gap-3 text-sm"
          >
            <span className="min-w-0 break-words">{row.key}</span>
            <span className="shrink-0 text-muted">
              {row.wins}V {row.losses}D {row.draws}E · {formatWinRate(row.winRate)}
            </span>
          </li>
        ))}
      </ul>
    </section>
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
                  <span>
                    <span className="font-semibold">{resultLabel(match.result)}</span>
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
                        <p className="font-semibold">
                          Jogo {game.index}: {game.selfScore}–{game.opponentScore}
                          {game.winner
                            ? ` · ${sideLabel(game.winner)}`
                            : " · Empate"}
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

export function PlayStatsPanel({ stats }: { stats: PlayStats }) {
  return (
    <div className="space-y-5">
      <section className="summary-teal-band">
        <p className="summary-label font-display">Registo</p>
        <p className="mt-2 font-hero text-brand-off-white">
          {stats.record.wins}V · {stats.record.losses}D · {stats.record.draws}E
        </p>
        <p className="mt-2 text-sm text-brand-aquamarine">
          {stats.record.matches} partidas · win rate{" "}
          {formatWinRate(stats.record.winRate)}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <SplitTable title="Contra legends" rows={stats.vsOpponentLegend} />
        <SplitTable title="Com as tuas legends" rows={stats.vsSelfLegend} />
        <SplitTable
          title="Contra battlefields"
          rows={stats.vsOpponentBattlefield}
        />
        <SplitTable title="Com os teus battlefields" rows={stats.vsSelfBattlefield} />
      </div>

      <section className="card space-y-3">
        <h3 className="font-display">Quem começou</h3>
        <ul className="space-y-2 text-sm">
          {stats.firstPlayer.map((row) => (
            <li key={row.key} className="flex justify-between gap-3">
              <span>
                {row.key === "unset"
                  ? "Não definido"
                  : row.key === "self"
                    ? "Tu"
                    : "Adversário"}
              </span>
              <span className="text-muted">
                {row.matches === 0
                  ? "—"
                  : `${row.wins}V ${row.losses}D ${row.draws}E · ${formatWinRate(row.winRate)}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3">
        <h3 className="font-display">Como se marcaram os pontos</h3>
        <p className="text-sm">
          Tu: Hold {stats.pointsByMethod.self.hold} · Conquer{" "}
          {stats.pointsByMethod.self.conquer} · Ability{" "}
          {stats.pointsByMethod.self.ability}
        </p>
        <p className="text-sm">
          Adversário: Hold {stats.pointsByMethod.opponent.hold} · Conquer{" "}
          {stats.pointsByMethod.opponent.conquer} · Ability{" "}
          {stats.pointsByMethod.opponent.ability}
        </p>
      </section>
    </div>
  );
}
