"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  Heart,
  Layers,
  LogOut,
  ScanLine,
  Swords,
  Users,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/avatar";
import {
  PERSON_NAME_MAX_LENGTH,
  ownVisibleName,
  parseDisplayName,
} from "@/lib/display-name";
import { isNavActive } from "@/lib/nav-active";
import { stopActiveCameraStreams } from "@/lib/stop-active-camera-streams";

export const NAV_LINKS = [
  { href: "/collection", label: "Coleção", icon: Layers },
  { href: "/portfolio", label: "Valor", icon: ChartNoAxesCombined },
  { href: "/play", label: "Play", icon: Swords },
  { href: "/scan", label: "Scan", icon: ScanLine },
] as const;

function leaveScanIfNeeded(pathname: string, href: string) {
  if (pathname.startsWith("/scan") && href !== "/scan") {
    stopActiveCameraStreams();
  }
}

function NavLink({
  href,
  label,
  icon: Icon,
  pathname,
}: (typeof NAV_LINKS)[number] & { pathname: string }) {
  const active = isNavActive(pathname, href);

  return (
    <Link
      href={href}
      className={`nav-pill ${active ? "nav-pill-active" : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={() => leaveScanIfNeeded(pathname, href)}
    >
      <Icon size={18} aria-hidden />
      <span>{label}</span>
    </Link>
  );
}

export function DesktopNav({ pathname }: { pathname: string }) {
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
      {NAV_LINKS.map((link) => (
        <NavLink key={link.href} {...link} pathname={pathname} />
      ))}
    </nav>
  );
}

function MobileTabLink({
  href,
  label,
  icon: Icon,
  pathname,
}: (typeof NAV_LINKS)[number] & { pathname: string }) {
  const active = isNavActive(pathname, href);

  return (
    <Link
      href={href}
      className={`mobile-tab-link relative z-[1] flex min-h-[3.75rem] flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-semibold transition-colors touch-manipulation select-none ${
        active ? "text-brand-dark-teal" : "text-muted"
      }`}
      aria-current={active ? "page" : undefined}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" && event.button !== 0) {
          return;
        }
        // Stop the camera on press so iOS can release the native video layer
        // before the route change. Do not preventDefault here.
        leaveScanIfNeeded(pathname, href);
      }}
      onClick={() => leaveScanIfNeeded(pathname, href)}
    >
      {active ? (
        <span
          className="pointer-events-none absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand-teal"
          aria-hidden
        />
      ) : null}
      <Icon
        size={20}
        strokeWidth={active ? 2.5 : 1.75}
        aria-hidden
        className="pointer-events-none"
      />
      <span className="pointer-events-none">{label}</span>
    </Link>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useLayoutEffect(() => {
    setMounted(true);
  }, []);

  const bar = (
    <nav
      className="mobile-tab-bar safe-area-bottom fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-header-bg md:hidden"
      aria-label="Navegação principal"
    >
      <div className="app-container flex">
        {NAV_LINKS.map((link) => (
          <MobileTabLink key={link.href} {...link} pathname={pathname} />
        ))}
      </div>
    </nav>
  );

  if (!mounted) {
    return bar;
  }

  return createPortal(bar, document.body);
}

export function AccountMenu({ email }: { email?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const visibleName = savedName?.trim()
    ? ownVisibleName(savedName)
    : email?.trim() || "Jogador";

  useEffect(() => {
    let cancelled = false;
    async function loadDisplayName() {
      try {
        const res = await fetch("/api/profile");
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as { displayName?: string | null };
        if (!cancelled) {
          setSavedName(data.displayName ?? null);
        }
      } catch {
        // Keep the email fallback in the avatar until the next open.
      }
    }
    void loadDisplayName();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function saveDisplayName() {
    const parsed = parseDisplayName(nameDraft);
    if (!parsed.ok) {
      setNameError(parsed.error);
      return;
    }
    setSavingName(true);
    setNameError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: parsed.value }),
      });
      let data: { error?: string; displayName?: string | null } = {};
      try {
        data = (await res.json()) as {
          error?: string;
          displayName?: string | null;
        };
      } catch {
        /* ignore */
      }
      if (!res.ok) {
        setNameError(data.error ?? "Não foi possível guardar o nome.");
        return;
      }
      setSavedName(data.displayName ?? parsed.value);
      setEditingName(false);
      router.refresh();
    } catch {
      setNameError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div
      className="relative shrink-0"
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="btn-ghost flex min-h-11 items-center gap-1 p-1"
        aria-expanded={open}
        aria-label="Conta"
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar name={visibleName} />
        <ChevronDown size={16} aria-hidden />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1 shadow-lg">
          <p className="px-3 pt-2 text-sm font-semibold">{visibleName}</p>
          {email ? <p className="break-all px-3 pb-2 text-sm text-muted">{email}</p> : null}
          {editingName ? (
            <form
              className="space-y-2 px-3 py-2"
              onSubmit={(event) => {
                event.preventDefault();
                void saveDisplayName();
              }}
            >
              <label className="flex flex-col gap-1.5">
                <span className="field-label">O teu nome</span>
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={PERSON_NAME_MAX_LENGTH}
                  className="input-field w-full"
                  autoComplete="nickname"
                  required
                />
              </label>
              {nameError ? (
                <p role="alert" className="text-sm text-danger">
                  {nameError}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={savingName}
                  className="btn-primary"
                >
                  {savingName ? "A guardar…" : "Guardar"}
                </button>
                <button
                  type="button"
                  className="btn-ghost min-h-11 px-3 text-sm"
                  onClick={() => {
                    setEditingName(false);
                    setNameError(null);
                    setNameDraft(savedName?.trim() ?? "");
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
              onClick={() => {
                setEditingName(true);
                setNameDraft(savedName?.trim() ?? "");
                setNameError(null);
              }}
            >
              Alterar nome
            </button>
          )}
          <Link
            href="/wishlist"
            className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            onClick={() => setOpen(false)}
          >
            <Heart size={16} aria-hidden className="fill-current" /> Wishlist
          </Link>
          <Link
            href="/friends"
            className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            onClick={() => setOpen(false)}
          >
            <Users size={16} aria-hidden /> Amigos
          </Link>
          <Link
            href="/copia"
            className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            onClick={() => setOpen(false)}
          >
            <Archive size={16} aria-hidden /> Cópia de segurança
          </Link>
          <Link
            href="/ajuda"
            className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            onClick={() => setOpen(false)}
          >
            <CircleHelp size={16} aria-hidden /> Ajuda
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="btn-ghost flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
            >
              <LogOut size={16} aria-hidden /> Sair
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
