"use client";

import Link from "next/link";
import { HOME_SCREEN_HELP_HREF } from "@/lib/home-screen-hint";

export function HomeScreenHintCopy() {
  return (
    <p className="text-sm text-muted">
      Enquanto o site estiver aberto no browser, a barra do browser fica
      visível. Adicionar ao ecrã principal tira essa barra. Os passos estão em{" "}
      <Link href={HOME_SCREEN_HELP_HREF} className="link-brand">
        Ajuda
      </Link>
      .
    </p>
  );
}

export function PlayHomeScreenHintCard({
  onDismiss,
}: {
  onDismiss: () => void;
}) {
  return (
    <section
      className="card space-y-3"
      aria-labelledby="play-home-screen-hint-title"
    >
      <h2 id="play-home-screen-hint-title" className="font-display">
        Ecrã principal
      </h2>
      <HomeScreenHintCopy />
      <button type="button" className="btn-primary" onClick={onDismiss}>
        Percebi
      </button>
    </section>
  );
}

export function PlayHomeScreenHintDialog({
  onClose,
}: {
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-brand-dark-teal/40 p-4 sm:items-center"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-brand-teal/10"
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-fullscreen-hint-title"
      >
        <h2 id="play-fullscreen-hint-title" className="font-display">
          Ecrã principal
        </h2>
        <div className="mt-2">
          <HomeScreenHintCopy />
        </div>
        <button
          type="button"
          className="btn-primary mt-4 w-full"
          onClick={onClose}
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
