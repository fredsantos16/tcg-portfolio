import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthQueryAlert } from "@/components/auth-query-alert";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { error } = await searchParams;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a href="#main-content" className="skip-link">
        Saltar para o conteúdo
      </a>
      <div
        id="main-content"
        className="flex flex-1 flex-col justify-center px-4 py-10 safe-area-top"
      >
        <div className="mb-8 flex flex-col items-center gap-3">
          <BrandLogo className="h-10 w-auto" priority />
          <p className="font-hero text-center text-sm text-brand-aquamarine">
            Abre. Coleciona. Protege.
          </p>
        </div>
        <AuthQueryAlert errorCode={error} />
        <AuthForm mode="login" />
        <p className="mx-auto mt-4 max-w-md text-center text-sm text-muted">
          Novo?{" "}
          <Link href="/register" className="link-brand">
            Registo com convite
          </Link>
        </p>
      </div>
      <SiteFooter />
    </div>
  );
}