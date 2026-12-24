"use client";

import Link from "next/link";
import { ChartNoAxesCombined, ChevronDown, Layers, LogOut, ScanLine, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/avatar";

export const NAV_LINKS = [
  { href: "/collection", label: "Coleção", icon: Layers },
  { href: "/portfolio", label: "Valor", icon: ChartNoAxesCombined },
  { href: "/friends", label: "Amigos", icon: Users },
  { href: "/scan", label: "Scan", icon: ScanLine },
] as const;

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
    <nav
      className="hidden items-center gap-1 md:flex"
      aria-label="Navegação principal"
    >
      {NAV_LINKS.map((link) => (
        <NavLink key={link.href} {...link} pathname={pathname} />
      ))}
    </nav>
  );
}

export function MobileTabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      className="safe-area-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-header-bg/98 backdrop-blur md:hidden"
      aria-label="Navegação principal"
    >
      <div className="app-container flex">
        {NAV_LINKS.map((link) => {
          const active = isNavActive(pathname, link.href);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`relative flex min-h-15 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "text-brand-dark-teal"
                  : "text-muted"
              }`}
              aria-current={active ? "page" : undefined}
            >
              {active ? (
                <span
                  className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand-teal"
                  aria-hidden
                />
              ) : null}
              <Icon size={20} strokeWidth={active ? 2.5 : 1.75} aria-hidden />
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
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
        <div
          className="absolute right-0 top-full z-40 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1 shadow-lg"
        >
          {email ? (
            <p className="break-all px-3 py-2 text-sm text-muted">
              {email}
            </p>
          ) : null}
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