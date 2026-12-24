"use client";

import Link from "next/link";
import { useState } from "react";

type Friend = {
  id: string;
  friendId: string;
  displayName: string | null;
  friendCode: string;
};

export function FriendsPanel({
  initialFriends,
  myFriendCode,
}: {
  initialFriends: Friend[];
  myFriendCode: string;
}) {
  const [friends, setFriends] = useState(initialFriends);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function addFriend() {
    setError(null);
    setAdding(true);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendCode: code }),
      });
      let data: { error?: string } = {};
      try {
        data = (await res.json()) as { error?: string };
      } catch {
        /* ignore */
      }
      if (!res.ok) {
        setError(data.error ?? "Não foi possível adicionar o amigo.");
        return;
      }
      const refreshed = await fetch("/api/friends");
      const list = (await refreshed.json()) as { friends: Friend[] };
      setFriends(list.friends);
      setCode("");
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setAdding(false);
    }
  }

  async function copyFriendCode() {
    try {
      await navigator.clipboard.writeText(myFriendCode);
      setCopyMessage("Código copiado.");
      window.setTimeout(() => setCopyMessage(null), 2000);
    } catch {
      setCopyMessage("Não foi possível copiar.");
    }
  }

  async function shareFriendCode() {
    const text = `Junta-te à minha rede no Portfolio Riftbound · SealedUp. O meu código de amigo: ${myFriendCode}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Código de amigo — SealedUp",
          text,
        });
        return;
      } catch {
        /* user cancelled */
      }
    }
    await copyFriendCode();
  }

  return (
    <div className="min-w-0 space-y-6">
      <section className="card space-y-3">
        <p className="field-label">O teu código de amigo</p>
        <p className="overflow-safe break-all font-mono text-2xl tracking-widest">
          {myFriendCode}
        </p>
        <p className="text-sm text-muted">
          Quem adicionar este código vê a tua coleção em só leitura (valor e
          cartas).
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={copyFriendCode}
            className="btn-ghost min-h-11 border border-border text-sm"
          >
            Copiar código
          </button>
          <button
            type="button"
            onClick={shareFriendCode}
            className="btn-primary text-sm"
          >
            Partilhar
          </button>
        </div>
        {copyMessage ? (
          <p role="status" aria-live="polite" className="text-xs font-medium text-success">
            {copyMessage}
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-brand-teal">Adicionar amigo</h2>
        <div className="flex min-w-0 flex-col gap-3">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="field-label">Código do amigo</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex.: ABC123"
              className="input-field w-full font-mono"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            onClick={addFriend}
            disabled={adding}
            className="btn-primary w-full min-w-0 text-sm sm:w-auto sm:self-start"
          >
            {adding ? "A adicionar…" : "Adicionar"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </section>

      <section className="min-w-0">
        <h2 className="font-display mb-2 text-brand-teal">Amigos</h2>
        {friends.length === 0 ? (
          <div className="empty-state-brand px-5 py-8 text-center">
            <p className="font-display text-brand-teal">Ainda sem amigos</p>
            <p className="mt-2 text-sm text-muted">
              Partilha o teu código em cima para outros te adicionarem e verem a
              tua coleção.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {friends.map((f) => (
              <li key={f.id} className="min-w-0">
                <Link
                  href={`/friends/${f.friendId}`}
                  className="card block min-w-0 px-4 py-3 transition-colors hover:border-brand-teal/40"
                >
                  <span className="block break-all font-medium [overflow-wrap:anywhere]">
                    {f.displayName ?? "Jogador"}
                  </span>
                  <span className="text-xs text-muted">({f.friendCode})</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}