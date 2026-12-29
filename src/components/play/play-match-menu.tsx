"use client";

import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type LeaveStep = "closed" | "choose" | "confirm-abandon";

export function PlayMatchMenu({
  onPause,
  onAbandon,
}: {
  onPause: () => void;
  onAbandon: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaveStep, setLeaveStep] = useState<LeaveStep>("closed");
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen && leaveStep === "closed") {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }
      setMenuOpen(false);
      setLeaveStep("closed");
      triggerRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, leaveStep]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  function closeAll() {
    setMenuOpen(false);
    setLeaveStep("closed");
  }

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className="btn-ghost min-h-11 px-3"
        aria-label="Menu da partida"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => {
          setLeaveStep("closed");
          setMenuOpen((open) => !open);
        }}
      >
        <Menu size={18} aria-hidden />
      </button>
      {menuOpen ? (
        <div
          className="absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-border bg-surface p-1 shadow-lg"
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            className="btn-ghost flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-sm"
            onClick={() => {
              setMenuOpen(false);
              setLeaveStep("choose");
            }}
          >
            Sair
          </button>
        </div>
      ) : null}

      {leaveStep !== "closed" ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-brand-dark-teal/40 p-4 sm:items-center"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAll();
            }
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-surface p-4 shadow-lg ring-1 ring-brand-teal/10"
            role="dialog"
            aria-modal="true"
            aria-labelledby="play-leave-title"
          >
            {leaveStep === "choose" ? (
              <>
                <h2 id="play-leave-title" className="font-display">
                  Sair da partida
                </h2>
                <p className="mt-2 text-sm text-muted">
                  Podes pausar e continuar depois neste dispositivo, ou
                  abandonar e descartar o progresso.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      closeAll();
                      onPause();
                    }}
                  >
                    Pausar
                  </button>
                  <button
                    type="button"
                    className="play-choice"
                    onClick={() => setLeaveStep("confirm-abandon")}
                  >
                    Abandonar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost min-h-11"
                    onClick={closeAll}
                  >
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 id="play-leave-title" className="font-display">
                  Abandonar a partida?
                </h2>
                <p className="mt-2 text-sm text-muted">
                  O progresso perde-se. A partida não entra no histórico e não
                  fica em pausa.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      closeAll();
                      onAbandon();
                    }}
                  >
                    Abandonar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost min-h-11"
                    onClick={() => setLeaveStep("choose")}
                  >
                    Voltar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
