import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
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
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/collection" className="font-semibold tracking-tight">
            Riftbound Portfolio
          </Link>
          <nav className="flex flex-wrap items-center gap-2 text-sm">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full px-3 py-1 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-full px-3 py-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                Sair
              </button>
            </form>
          </nav>
        </div>
        {email ? (
          <p className="mx-auto max-w-3xl truncate px-4 pb-2 text-xs text-zinc-500">
            {email}
          </p>
        ) : null}
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      <SiteFooter />
    </div>
  );
}