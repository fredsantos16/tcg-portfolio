import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { BrandLogo } from "@/components/brand-logo";
import { SiteFooter } from "@/components/site-footer";

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <div className="flex flex-1 flex-col justify-center px-4 py-10">
        <div className="mb-8 flex justify-center">
          <BrandLogo className="h-10 w-auto" priority />
        </div>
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