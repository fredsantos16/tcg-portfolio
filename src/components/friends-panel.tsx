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

  async function addFriend() {
    setError(null);
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendCode: code }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error ?? "Erro");
      return;
    }
    const refreshed = await fetch("/api/friends");
    const list = (await refreshed.json()) as { friends: Friend[] };
    setFriends(list.friends);
    setCode("");
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <p className="text-sm text-zinc-400">O teu código de amigo</p>
        <p className="text-2xl font-mono tracking-widest">{myFriendCode}</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Adicionar amigo</h2>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="CÓDIGO"
            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono"
          />
          <button
            type="button"
            onClick={addFriend}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm"
          >
            Adicionar
          </button>
        </div>
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-medium">Amigos</h2>
        <ul className="space-y-2">
          {friends.map((f) => (
            <li key={f.id}>
              <Link
                href={`/friends/${f.friendId}`}
                className="block rounded-xl border border-zinc-800 bg-zinc-900/30 px-4 py-3 hover:bg-zinc-800/60"
              >
                {f.displayName ?? "Jogador"}{" "}
                <span className="text-xs text-zinc-500">({f.friendCode})</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}