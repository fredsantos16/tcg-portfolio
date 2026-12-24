import { BrandLogo } from "@/components/brand-logo";

export function AuthMarketingPanel() {
  return (
    <div className="auth-hero-panel flex flex-col justify-between safe-area-top px-6 py-10 md:px-10 md:py-14">
      <BrandLogo color="light" className="h-9 w-auto md:h-10" priority />
      <div className="mt-10 space-y-1 md:mt-0">
        <p className="auth-tagline-line">Abre.</p>
        <p className="auth-tagline-line">Coleciona.</p>
        <p className="auth-tagline-line text-brand-aquamarine">Protege.</p>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-brand-aquamarine/90 md:text-base">
          A tua coleção Riftbound num só sítio — valor, amigos e scan com a
          confiança SealedUp.
        </p>
      </div>
      <p className="mt-8 hidden text-xs text-brand-aquamarine/70 md:block">
        Portfolio privado para o grupo. Preços via cache Cardmarket.
      </p>
    </div>
  );
}