import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";

const links = [
  { href: "/collection", label: "Coleção" },
  { href: "/portfolio", label: "Valor" },
  { href: "/friends", label: "Amigos" },
  { href: "/scan", label: "Scan" },
];

export function AppShell({
  children,
  email,
}: {
  children: React.ReactNode;
  email?: string | null;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/collection" className="shrink-0">
            <BrandLogo variant="mark" className="h-8 w-auto max-w-[10.5rem]" priority />
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-2 text-sm">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="nav-pill">
                {link.label}
              </Link>
            ))}
            <form action={signOutAction}>
              <button type="submit" className="btn-ghost text-muted/80">
                Sair
              </button>
            </form>
          </nav>
        </div>
        {email ? (
          <p className="mx-auto max-w-3xl truncate px-4 pb-2 text-xs text-muted">
            {email}
          </p>
        ) : null}
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      <SiteFooter />
    </div>
  );
}