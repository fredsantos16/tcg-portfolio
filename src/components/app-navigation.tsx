"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";

export const NAV_LINKS = [
  { href: "/collection", label: "Coleção" },
  { href: "/portfolio", label: "Valor" },
  { href: "/friends", label: "Amigos" },
  { href: "/scan", label: "Scan" },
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
  pathname,
}: {
  href: string;
  label: string;
  pathname: string;
}) {
  const active = isNavActive(pathname, href);
  return (
    <Link
      href={href}
      className={`nav-pill ${active ? "nav-pill-active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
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
        <NavLink
          key={link.href}
          href={link.href}
          label={link.label}
          pathname={pathname}
        />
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
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`relative flex min-h-12 flex-1 flex-col items-center justify-center px-1 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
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
    <div className="relative shrink-0" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        className="btn-ghost flex max-w-[9rem] items-center gap-1 truncate text-sm sm:max-w-[14rem]"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="truncate">{email ? email : "Conta"}</span>
        <span aria-hidden className="text-muted">
          ▾
        </span>
      </button>
      {open ? (
        <div
          className="absolute right-0 top-full z-40 mt-1 min-w-[12rem] rounded-xl border border-border bg-surface py-1 shadow-lg"
          role="menu"
        >
          {email ? (
            <p className="truncate px-3 py-2 text-xs text-muted" role="none">
              {email}
            </p>
          ) : null}
          <form action={signOutAction} role="none">
            <button
              type="submit"
              className="btn-ghost w-full justify-start rounded-none px-3 py-2 text-left text-sm"
              role="menuitem"
            >
              Sair
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}