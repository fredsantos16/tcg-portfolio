"use client";

import { useState } from "react";
import { AuthDivider, AuthOAuthButtons } from "@/components/auth-oauth-buttons";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          inviteCode: mode === "register" ? inviteCode : undefined,
          displayName: mode === "register" ? displayName : undefined,
          mode,
        }),
      });

      let data: { error?: string; ok?: boolean };
      try {
        data = JSON.parse(await res.text()) as { error?: string; ok?: boolean };
      } catch {
        setError("Não foi possível enviar o link. Tenta de novo.");
        return;
      }

      if (!res.ok) {
        setError(data.error ?? "Não foi possível enviar o link.");
        return;
      }
      setMessage(
        "Verifica o email — enviámos um link de acesso. O link expira em poucos minutos.",
      );
    } catch {
      setError(
        "Sem ligação à internet. Verifica a rede e tenta enviar o link outra vez.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="card flex w-full flex-col gap-4 p-6 shadow-md md:p-8"
    >
      <h1 className="page-title">
        {mode === "register" ? "Registo (convite)" : "Entrar"}
      </h1>
      {mode === "register" ? (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="field-label">Código de convite</span>
            <input
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              className="input-field uppercase tracking-widest"
              autoComplete="off"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="field-label">Nome</span>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              className="input-field"
              autoComplete="nickname"
              placeholder="Como os amigos te vão ver"
            />
          </label>
        </>
      ) : null}
      <AuthOAuthButtons
        mode={mode}
        inviteCode={inviteCode}
        displayName={displayName}
      />
      <AuthDivider />
      <label className="flex flex-col gap-1.5">
        <span className="field-label">Email</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input-field"
          autoComplete="email"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" aria-live="polite" className="text-sm text-success">
          {message}
        </p>
      ) : null}
      <button type="submit" disabled={loading} className="btn-primary">
        {loading ? "A enviar…" : "Enviar link de acesso"}
      </button>
    </form>
  );
}