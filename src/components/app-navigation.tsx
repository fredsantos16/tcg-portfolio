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
  className,
}: {
  href: string;
  label: string;
  pathname: string;
  className: string;
}) {
  const active = isNavActive(pathname, href);
  return (
    <Link
      href={href}
      className={className}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}

export function DesktopNav({ pathname }: { pathname: string }) {
  return (
    <nav
      className="hidden items-center gap-1 text-sm md:flex"
      aria-label="Navegação principal"
    >
      {NAV_LINKS.map((link) => (
        <NavLink
          key={link.href}
          href={link.href}
          label={link.label}
          pathname={pathname}
          className={`nav-pill ${isNavActive(pathname, link.href) ? "bg-nav-hover text-foreground" : ""}`}
        />
      ))}
    </nav>
  );
}

export function MobileTabBar({ pathname }: { pathname: string }) {
  return (
    <nav
      className="safe-area-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur md:hidden"
      aria-label="Navegação principal"
    >
      <div className="mx-auto flex max-w-3xl">
        {NAV_LINKS.map((link) => {
          const active = isNavActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex min-h-11 flex-1 flex-col items-center justify-center px-1 py-2 text-xs font-medium transition-colors ${
                active ? "text-primary" : "text-muted"
              }`}
              aria-current={active ? "page" : undefined}
            >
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

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        className="btn-ghost flex max-w-[10rem] items-center gap-1 truncate text-sm md:max-w-[14rem]"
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
          className="absolute right-0 top-full z-40 mt-1 min-w-[12rem] rounded-xl border border-border bg-surface-elevated py-1 shadow-lg"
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