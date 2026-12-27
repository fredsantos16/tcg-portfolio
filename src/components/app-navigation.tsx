"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronDown,
  Layers,
  LogOut,
  ScanLine,
  Users,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/avatar";
import { stopActiveCameraStreams } from "@/lib/stop-active-camera-streams";

export const NAV_LINKS = [
  { href: "/collection", label: "Coleção", icon: Layers },
  { href: "/portfolio", label: "Valor", icon: ChartNoAxesCombined },
  { href: "/friends", label: "Amigos", icon: Users },
  { href: "/scan", label: "Scan", icon: ScanLine },
] as const;

/** If client navigation never commits, fall back to a full document load. */
const SOFT_NAV_FALLBACK_MS = 2500;

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/collection") {
    return pathname === "/collection" || pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function leaveScanIfNeeded(pathname: string, href: string) {
  if (pathname.startsWith("/scan") && href !== "/scan") {
    stopActiveCameraStreams();
  }
}

function useSoftNavFallback(href: string, active: boolean) {
  const timerRef = useRef<number | null>(null);

  function clearFallback() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    if (active) {
      clearFallback();
    }
  }, [active]);

  useEffect(() => () => clearFallback(), []);

  function armFallback() {
    clearFallback();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!isNavActive(window.location.pathname, href)) {
        window.location.assign(href);
      }
    }, SOFT_NAV_FALLBACK_MS);
  }

  return { armFallback, clearFallback };
}

function NavLinkPending({
  active,
  children,
}: {
  active: boolean;
  children: (pending: boolean) => React.ReactNode;
}) {
  const { pending } = useLinkStatus();
  return children(!active && pending);
}

function NavLink({
  href,
  label,
  icon: Icon,
  pathname,
}: (typeof NAV_LINKS)[number] & { pathname: string }) {
  const active = isNavActive(pathname, href);
  const { armFallback } = useSoftNavFallback(href, active);

  return (
    <Link
      href={href}
      className={`nav-pill ${active ? "nav-pill-active" : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        if (active) {
          event.preventDefault();
          return;
        }
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        leaveScanIfNeeded(pathname, href);
        armFallback();
      }}
    >
      <NavLinkPending active={active}>
        {(pending) => (
          <>
            <Icon size={18} aria-hidden />
            <span className={pending ? "nav-pill-pending rounded-full px-1" : undefined}>
              {label}
            </span>
          </>
        )}
      </NavLinkPending>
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
  const { armFallback } = useSoftNavFallback(href, active);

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
        if (active) {
          return;
        }
        // Stop the camera on press so iOS can release the native video layer
        // before the route change. Do not preventDefault here.
        leaveScanIfNeeded(pathname, href);
      }}
      onClick={(event) => {
        if (active) {
          event.preventDefault();
          return;
        }
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        leaveScanIfNeeded(pathname, href);
        armFallback();
      }}
    >
      <NavLinkPending active={active}>
        {(pending) => (
          <>
            {active ? (
              <span
                className="pointer-events-none absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand-teal"
                aria-hidden
              />
            ) : null}
            <Icon
              size={20}
              strokeWidth={active || pending ? 2.5 : 1.75}
              aria-hidden
              className="pointer-events-none"
            />
            <span className={`pointer-events-none ${pending ? "text-brand-dark-teal" : ""}`}>
              {label}
            </span>
          </>
        )}
      </NavLinkPending>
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
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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
        <Avatar name={email} />
        <ChevronDown size={16} aria-hidden />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-40 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1 shadow-lg">
          {email ? <p className="break-all px-3 py-2 text-sm text-muted">{email}</p> : null}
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
