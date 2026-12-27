"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronDown,
  Layers,
  LogOut,
  ScanLine,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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

const TAP_MOVE_THRESHOLD_PX = 12;

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/collection") {
    return pathname === "/collection" || pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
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
    >
      <Icon size={18} aria-hidden />
      {label}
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

type TapStart = { pointerId: number; x: number; y: number };

function MobileTabLink({
  href,
  label,
  icon: Icon,
  pathname,
  pendingHref,
  onPendingHref,
}: (typeof NAV_LINKS)[number] & {
  pathname: string;
  pendingHref: string | null;
  onPendingHref: (href: string | null) => void;
}) {
  const router = useRouter();
  const active = isNavActive(pathname, href);
  const pending = pendingHref === href;
  const tapStartRef = useRef<TapStart | null>(null);
  const navigatedFromPointerRef = useRef(false);

  const prepareLeaveScan = useCallback(() => {
    if (pathname.startsWith("/scan")) {
      stopActiveCameraStreams();
    }
  }, [pathname]);

  const goToTab = useCallback(() => {
    if (active || pendingHref) {
      return;
    }
    prepareLeaveScan();
    onPendingHref(href);
    router.push(href);
  }, [active, href, onPendingHref, pendingHref, prepareLeaveScan, router]);

  return (
    <Link
      href={href}
      prefetch
      className={`mobile-tab-link relative z-[1] flex min-h-[3.75rem] flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-semibold transition-colors touch-manipulation select-none active:scale-[0.98] ${
        active || pending ? "text-brand-dark-teal" : "text-muted"
      } ${pending ? "mobile-tab-link-pending" : ""}`}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" && event.button !== 0) {
          return;
        }
        if (active) {
          return;
        }
        tapStartRef.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
        prepareLeaveScan();
      }}
      onPointerCancel={() => {
        tapStartRef.current = null;
      }}
      onPointerUp={(event) => {
        const start = tapStartRef.current;
        tapStartRef.current = null;
        if (active || !start || start.pointerId !== event.pointerId) {
          return;
        }
        if (event.pointerType === "mouse") {
          return;
        }
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (dx * dx + dy * dy > TAP_MOVE_THRESHOLD_PX * TAP_MOVE_THRESHOLD_PX) {
          return;
        }
        event.preventDefault();
        navigatedFromPointerRef.current = true;
        goToTab();
      }}
      onClick={(event) => {
        if (active) {
          event.preventDefault();
          return;
        }
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        if (navigatedFromPointerRef.current) {
          event.preventDefault();
          navigatedFromPointerRef.current = false;
          return;
        }
        event.preventDefault();
        goToTab();
      }}
    >
      {active || pending ? (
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
      <span className="pointer-events-none">{label}</span>
    </Link>
  );
}

export function MobileTabBar({ pathname }: { pathname: string }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useLayoutEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) {
      return;
    }
    const handle = window.setTimeout(() => setPendingHref(null), 5_000);
    return () => window.clearTimeout(handle);
  }, [pendingHref]);

  useEffect(() => {
    for (const { href } of NAV_LINKS) {
      router.prefetch(href);
    }
  }, [router]);

  const bar = (
    <nav
      className="mobile-tab-bar safe-area-bottom fixed inset-x-0 bottom-0 z-50 border-t border-border bg-header-bg md:hidden"
      aria-label="Navegação principal"
    >
      <div className="app-container flex">
        {NAV_LINKS.map((link) => (
          <MobileTabLink
            key={link.href}
            {...link}
            pathname={pathname}
            pendingHref={pendingHref}
            onPendingHref={setPendingHref}
          />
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