import { SiteFooter } from "@/components/site-footer";

export function AuthPageShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a href="#main-content" className="skip-link">
        Saltar para o conteúdo
      </a>
      <main
        id="main-content"
        className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]"
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}