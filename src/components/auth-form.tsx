"use client";

import { useState } from "react";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    const res = await fetch("/api/auth/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        inviteCode: mode === "register" ? inviteCode : undefined,
        mode,
      }),
    });

    let data: { error?: string; ok?: boolean };
    try {
      data = JSON.parse(await res.text()) as { error?: string; ok?: boolean };
    } catch {
      setLoading(false);
      setError("Não foi possível enviar o link. Tenta de novo.");
      return;
    }
    setLoading(false);

    if (!res.ok) {
      setError(data.error ?? "Não foi possível enviar o link.");
      return;
    }
    setMessage("Verifica o email — enviámos um magic link.");
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6"
    >
      <h1 className="text-xl font-semibold">
        {mode === "register" ? "Registo (convite)" : "Entrar"}
      </h1>
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2"
          autoComplete="email"
        />
      </label>
      {mode === "register" ? (
        <label className="flex flex-col gap-1 text-sm">
          Código de convite
          <input
            required
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 uppercase tracking-widest"
          />
        </label>
      ) : null}
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-400">{message}</p> : null}
      <button
        type="submit"
        disabled={loading}
        className="rounded-xl bg-violet-600 px-4 py-2 font-medium text-white hover:bg-violet-500 disabled:opacity-60"
      >
        {loading ? "A enviar…" : "Enviar magic link"}
      </button>
    </form>
  );
}