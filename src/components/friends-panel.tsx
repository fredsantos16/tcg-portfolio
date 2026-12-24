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

  async function addFriend() {
    setError(null);
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendCode: code }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error ?? "Não foi possível adicionar o amigo.");
      return;
    }
    const refreshed = await fetch("/api/friends");
    const list = (await refreshed.json()) as { friends: Friend[] };
    setFriends(list.friends);
    setCode("");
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
    <div className="space-y-6">
      <section className="card space-y-3">
        <p className="text-sm text-muted">O teu código de amigo</p>
        <p className="text-2xl font-mono tracking-widest">{myFriendCode}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyFriendCode}
            className="btn-ghost border border-border text-sm"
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
          <p className="text-xs text-success">{copyMessage}</p>
        ) : null}
        <p className="text-xs text-muted">
          Partilha este código para outros te adicionarem e verem a tua coleção
          (só leitura).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg">Adicionar amigo</h2>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="CÓDIGO"
            className="input-field flex-1 font-mono"
          />
          <button type="button" onClick={addFriend} className="btn-primary text-sm">
            Adicionar
          </button>
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </section>

      <section>
        <h2 className="font-display mb-2 text-lg">Amigos</h2>
        {friends.length === 0 ? (
          <p className="text-sm text-muted">
            Ainda sem amigos — partilha o teu código acima para começarem a ver
            a tua coleção.
          </p>
        ) : (
          <ul className="space-y-2">
            {friends.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/friends/${f.friendId}`}
                  className="block rounded-xl border border-border bg-surface/40 px-4 py-3 transition-colors hover:bg-nav-hover"
                >
                  {f.displayName ?? "Jogador"}{" "}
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