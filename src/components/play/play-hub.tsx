"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { PlayHomeScreenHintCard } from "@/components/play/play-home-screen-hint";
import { PlayRecentMatches, PlayStatsPanel } from "@/components/play/play-history";
import { PlayScorer } from "@/components/play/play-scorer";
import { PlaySetup } from "@/components/play/play-setup";
import {
  readBrowserHomeScreenHintEnvironment,
  readHomeScreenHintDismissed,
  shouldShowAutomaticHomeScreenHint,
  writeHomeScreenHintDismissed,
} from "@/lib/home-screen-hint";
import {
  GAME_LABELS,
  GAME_SLUGS,
  isPlayImplemented,
  solePlayableGame,
  type GameSlug,
} from "@/lib/games";
import { matchAfterLeaveAction } from "@/lib/play/leave";
import { createMatch } from "@/lib/play/match";
import { toSavedPlayMatch } from "@/lib/play/serialize";
import { summarizePlayStats } from "@/lib/play/stats";
import { readStoredMatch, writeStoredMatch } from "@/lib/play/storage";
import type {
  PlayCatalog,
  PlayMatchSetup,
  PlayMatchState,
  SavedPlayMatch,
} from "@/lib/play/types";

type HubView = "home" | "setup" | "match";
type HomeTab = "play" | "stats";

export function PlayHub({
  userId,
  initialMatches,
  catalog,
  migrationHint,
}: {
  userId: string;
  initialMatches: SavedPlayMatch[];
  catalog: PlayCatalog;
  migrationHint?: string;
}) {
  const [view, setView] = useState<HubView>("home");
  const [homeTab, setHomeTab] = useState<HomeTab>("play");
  const [selectedGame, setSelectedGame] = useState<GameSlug | null>(null);
  const [pickingGame, setPickingGame] = useState(false);
  const [match, setMatch] = useState<PlayMatchState | null>(null);
  const [matches, setMatches] = useState(initialMatches);
  const [statsLegend, setStatsLegend] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showHomeScreenHint, setShowHomeScreenHint] = useState(false);

  useEffect(() => {
    const stored = readStoredMatch(userId);
    if (stored) {
      setMatch(stored);
      if (stored.phase === "finished") {
        setView("match");
      }
    }
  }, [userId]);

  useEffect(() => {
    writeStoredMatch(userId, match);
  }, [userId, match]);

  useEffect(() => {
    setShowHomeScreenHint(
      shouldShowAutomaticHomeScreenHint({
        environment: readBrowserHomeScreenHintEnvironment(window),
        dismissed: readHomeScreenHintDismissed(window.localStorage),
      }),
    );
  }, []);

  function dismissHomeScreenHint() {
    writeHomeScreenHintDismissed(window.localStorage);
    setShowHomeScreenHint(false);
  }

  const resumeAvailable = Boolean(match && match.phase !== "finished" && view === "home");
  const onlyPlayableGame = solePlayableGame();

  async function refreshHistory() {
    try {
      const res = await fetch("/api/play/matches");
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as {
        matches?: SavedPlayMatch[];
      };
      if (Array.isArray(data.matches)) {
        setMatches(data.matches);
      }
    } catch {
      /* o histórico desta sessão mantém-se */
    }
  }

  async function persistFinished(finished: PlayMatchState): Promise<boolean> {
    setSaving(true);
    setSaveError(null);
    try {
      const payload = toSavedPlayMatch(finished);
      const res = await fetch("/api/play/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        let message = "Não foi possível guardar a partida.";
        try {
          const data = (await res.json()) as { message?: string; error?: string };
          message = data.message ?? data.error ?? message;
        } catch {
          /* ignore */
        }
        setSaveError(message);
        return false;
      }
      await refreshHistory();
      return true;
    } catch {
      setSaveError("Sem ligação. A partida não ficou guardada.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function startMatch(setup: PlayMatchSetup) {
    const next = createMatch(setup);
    setMatch(next);
    setView("match");
    setSaveError(null);
    setPickingGame(false);
  }

  function beginNewMatch() {
    if (onlyPlayableGame) {
      setSelectedGame(onlyPlayableGame);
      setPickingGame(false);
      setView("setup");
      return;
    }
    setPickingGame(true);
    setHomeTab("play");
  }

  async function leaveMatch() {
    if (match?.phase === "finished") {
      const saved = await persistFinished(match);
      if (!saved) {
        return;
      }
      setMatch(null);
    }
    setView("home");
    setHomeTab("play");
  }

  function pauseMatch() {
    if (!match) {
      return;
    }
    setMatch(matchAfterLeaveAction(match, "pause"));
    setView("home");
    setHomeTab("play");
  }

  function abandonMatch() {
    if (!match) {
      return;
    }
    setMatch(matchAfterLeaveAction(match, "abandon"));
    setView("home");
    setHomeTab("play");
    setSaveError(null);
  }

  const recentMatches = useMemo(
    () => <PlayRecentMatches matches={matches} />,
    [matches],
  );
  const stats = useMemo(
    () => summarizePlayStats(matches, { selfLegend: statsLegend }),
    [matches, statsLegend],
  );

  useEffect(() => {
    if (statsLegend && !stats.playedLegends.includes(statsLegend)) {
      setStatsLegend(null);
    }
  }, [stats.playedLegends, statsLegend]);

  if (view === "match" && match) {
    return (
      <>
        <PlayScorer
          match={match}
          catalog={catalog}
          saveError={saveError}
          saving={saving}
          onChange={setMatch}
          onExit={() => {
            void leaveMatch();
          }}
          onPause={pauseMatch}
          onAbandon={abandonMatch}
        />
      </>
    );
  }

  return (
    <div className="play-hub min-w-0 space-y-6">
      {view === "home" && showHomeScreenHint ? (
        <PlayHomeScreenHintCard onDismiss={dismissHomeScreenHint} />
      ) : null}
      <PageHeader
        title="Play"
        subtitle="Começa uma partida no mesmo telemóvel. O histórico fica em Jogar; o registo e as análises ficam em Estatísticas."
      />

      {migrationHint ? (
        <p className="rounded-xl bg-brand-amber/20 px-3 py-2 text-sm">{migrationHint}</p>
      ) : null}
      {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}

      {view === "setup" && selectedGame === "riftbound" ? (
        <PlaySetup
          catalog={catalog}
          onCancel={() => {
            setView("home");
            setPickingGame(false);
          }}
          onStart={startMatch}
        />
      ) : pickingGame ? (
        <section className="space-y-3">
          <h2 className="font-display">Escolhe o TCG</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {GAME_SLUGS.map((game) => {
              const ready = isPlayImplemented(game);
              return (
                <button
                  key={game}
                  type="button"
                  disabled={!ready}
                  className="card flex min-h-24 flex-col items-start justify-center text-left disabled:opacity-70"
                  onClick={() => {
                    setSelectedGame(game);
                    setPickingGame(false);
                    setView("setup");
                  }}
                >
                  <span className="font-display">{GAME_LABELS[game]}</span>
                  <span className="mt-1 text-sm text-muted">
                    {ready ? "Hold, Conquer e Ability até 8 pontos" : "Em breve"}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="btn-ghost min-h-11"
            onClick={() => setPickingGame(false)}
          >
            Voltar
          </button>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Play">
            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "play"}
              className={`nav-pill min-h-11 px-4 ${
                homeTab === "play" ? "nav-pill-active" : ""
              }`}
              onClick={() => setHomeTab("play")}
            >
              Jogar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={homeTab === "stats"}
              className={`nav-pill min-h-11 px-4 ${
                homeTab === "stats" ? "nav-pill-active" : ""
              }`}
              onClick={() => setHomeTab("stats")}
            >
              Estatísticas
            </button>
          </div>

          {homeTab === "play" ? (
            <div className="space-y-6">
              {resumeAvailable ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    className="btn-primary w-full sm:w-auto"
                    onClick={() => setView("match")}
                  >
                    Continuar partida
                  </button>
                  <button
                    type="button"
                    className="btn-ghost min-h-11"
                    onClick={beginNewMatch}
                  >
                    Nova partida
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary w-full sm:w-auto"
                  onClick={beginNewMatch}
                >
                  Nova partida
                </button>
              )}
              {recentMatches}
            </div>
          ) : (
            <PlayStatsPanel
              stats={stats}
              selectedLegend={statsLegend}
              onSelectLegend={setStatsLegend}
            />
          )}
        </>
      )}
    </div>
  );
}
