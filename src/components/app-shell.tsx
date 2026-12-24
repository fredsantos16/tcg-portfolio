"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import {
  AccountMenu,
  DesktopNav,
  MobileTabBar,
} from "@/components/app-navigation";
import { SiteFooter } from "@/components/site-footer";

export function AppShell({
  children,
  email,
}: {
  children: React.ReactNode;
  email?: string | null;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh min-w-0 flex-col overflow-x-clip bg-background text-foreground">
      <a href="#main-content" className="skip-link">
        Saltar para o conteúdo
      </a>
      <header className="safe-area-top sticky top-0 z-20 border-b border-border bg-header-bg/95 backdrop-blur">
        <div className="app-container flex items-center justify-between gap-3 py-3">
          <Link href="/collection" className="shrink-0">
            <BrandLogo
              variant="full"
              color="dark"
              className="hidden h-8 w-auto max-w-[10rem] sm:block"
              priority
            />
            <BrandLogo
              variant="mark"
              color="dark"
              className="h-8 w-auto max-w-[2.5rem] sm:hidden"
              priority
            />
          </Link>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <DesktopNav pathname={pathname} />
            <AccountMenu email={email} />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="main-with-mobile-nav app-container flex-1 py-6 md:py-8"
      >
        {children}
      </main>
      <SiteFooter />
      <MobileTabBar pathname={pathname} />
    </div>
  );
}