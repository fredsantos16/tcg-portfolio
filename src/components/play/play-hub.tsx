"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { PlayHistory } from "@/components/play/play-history";
import { PlayScorer } from "@/components/play/play-scorer";
import { PlaySetup } from "@/components/play/play-setup";
import {
  GAME_LABELS,
  GAME_SLUGS,
  isPlayImplemented,
  type GameSlug,
} from "@/lib/games";
import { createMatch } from "@/lib/play/match";
import { toSavedPlayMatch } from "@/lib/play/serialize";
import { summarizePlayStats, type PlayStats } from "@/lib/play/stats";
import { readStoredMatch, writeStoredMatch } from "@/lib/play/storage";
import type {
  PlayCatalog,
  PlayMatchSetup,
  PlayMatchState,
  SavedPlayMatch,
} from "@/lib/play/types";

type HubView = "home" | "setup" | "match";

export function PlayHub({
  userId,
  initialMatches,
  initialStats,
  catalog,
  migrationHint,
}: {
  userId: string;
  initialMatches: SavedPlayMatch[];
  initialStats: PlayStats;
  catalog: PlayCatalog;
  migrationHint?: string;
}) {
  const [view, setView] = useState<HubView>("home");
  const [selectedGame, setSelectedGame] = useState<GameSlug | null>(null);
  const [match, setMatch] = useState<PlayMatchState | null>(null);
  const [matches, setMatches] = useState(initialMatches);
  const [stats, setStats] = useState(initialStats);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

  const resumeAvailable = Boolean(match && view === "home");

  async function refreshHistory() {
    try {
      const res = await fetch("/api/play/matches");
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as {
        matches?: SavedPlayMatch[];
        stats?: PlayStats;
      };
      if (Array.isArray(data.matches)) {
        setMatches(data.matches);
        setStats(data.stats ?? summarizePlayStats(data.matches));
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
  }

  const history = useMemo(
    () => <PlayHistory matches={matches} stats={stats} />,
    [matches, stats],
  );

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
        />
      </>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Play"
        subtitle="Marca os pontos no mesmo telemóvel. O histórico e as estatísticas ficam neste separador."
      />

      {migrationHint ? (
        <p className="rounded-xl bg-brand-amber/20 px-3 py-2 text-sm">{migrationHint}</p>
      ) : null}
      {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}

      {view === "setup" && selectedGame === "riftbound" ? (
        <PlaySetup
          catalog={catalog}
          onCancel={() => setView("home")}
          onStart={startMatch}
        />
      ) : (
        <>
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
          </section>

          {resumeAvailable ? (
            <button
              type="button"
              className="btn-mint"
              onClick={() => setView("match")}
            >
              Continuar partida
            </button>
          ) : null}

          {history}
        </>
      )}
    </div>
  );
}
