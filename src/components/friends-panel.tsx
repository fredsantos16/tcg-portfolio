"use client";

import Link from "next/link";
import { ChevronRight, Copy, Share2, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";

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
        body: JSON.stringify({ friendCode: code.trim() }),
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
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyFriendCode();
  }

  return (
    <div className="grid min-w-0 gap-5 md:grid-cols-2">
      <section className="card min-w-0 space-y-4 p-5 sm:p-6">
        <h2 className="font-display text-brand-teal">O teu código de amigo</h2>
        <div className="flex flex-wrap items-center gap-2">
          <p className="break-all font-mono text-2xl font-semibold tracking-widest">
            {myFriendCode}
          </p>
          <button
            type="button"
            onClick={copyFriendCode}
            className="btn-ghost inline-flex size-11 items-center justify-center bg-brand-aquamarine/45"
            aria-label="Copiar código"
            title="Copiar código"
          >
            <Copy size={18} aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={shareFriendCode}
            className="btn-mint inline-flex items-center gap-2"
          >
            <Share2 size={16} aria-hidden />
            Partilhar
          </button>
          <p role="status" className="text-sm font-medium text-muted">
            {copyMessage}
          </p>
        </div>
      </section>

      <section className="card min-w-0 space-y-4 p-5 sm:p-6">
        <h2 className="font-display text-brand-teal">Adicionar amigo</h2>
        <form
          className="flex min-w-0 flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!adding && code.trim().length >= 4) void addFriend();
          }}
        >
          <label className="flex min-w-0 flex-1 basis-44 flex-col gap-1.5 sm:max-w-60">
            <span className="field-label">Código do amigo</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex.: ABC123XY"
              maxLength={16}
              required
              className="input-field w-full font-mono"
              autoComplete="off"
            />
          </label>
          <button
            type="submit"
            disabled={adding || code.trim().length < 4}
            className="btn-primary inline-flex w-full items-center justify-center gap-2 sm:w-auto"
          >
            <UserPlus size={17} aria-hidden />
            {adding ? "A adicionar…" : "Adicionar"}
          </button>
        </form>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </section>

      <section className="mt-2 min-w-0 md:col-span-2">
        <h2 className="font-display mb-3 text-brand-teal">
          Os teus amigos ({friends.length})
        </h2>
        {friends.length === 0 ? (
          <div className="empty-state-brand px-5 py-8 text-center">
            <Users size={32} className="mx-auto mb-3 text-brand-teal" aria-hidden />
            <p className="font-semibold">Ainda não adicionaste amigos</p>
            <p className="mt-1 text-sm text-muted">
              Partilha o teu código ou introduz o de um amigo para começar.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {friends.map((f) => (
              <li key={f.id} className="min-w-0">
                <Link
                  href={`/friends/${f.friendId}`}
                  className="card flex h-full min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-nav-hover"
                >
                  <Avatar name={f.displayName?.trim() || f.friendCode} />
                  <span className="min-w-0 flex-1 break-all">
                    <span className="block font-semibold">
                      {f.displayName?.trim() || "Jogador"}
                    </span>
                    <span className="text-xs text-muted">{f.friendCode}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-brand-teal" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
