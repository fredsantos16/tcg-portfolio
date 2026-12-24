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
    setMessage("Verifica o email — enviámos um link de acesso. O link expira em poucos minutos.");
  }

  return (
    <form
      onSubmit={onSubmit}
      className="card mx-auto flex w-full max-w-md flex-col gap-4 p-6"
    >
      <h1 className="page-title">
        {mode === "register" ? "Registo (convite)" : "Entrar"}
      </h1>
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input-field"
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
            className="input-field uppercase tracking-widest"
          />
        </label>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-success">{message}</p> : null}
      <button type="submit" disabled={loading} className="btn-primary">
        {loading ? "A enviar…" : "Enviar link de acesso"}
      </button>
    </form>
  );
}