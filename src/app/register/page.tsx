import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthMarketingPanel } from "@/components/auth-marketing-panel";
import { AuthPageShell } from "@/components/auth-page-shell";
import { AuthQueryAlert } from "@/components/auth-query-alert";

export const metadata: Metadata = {
  title: "Registo · Riftbound | SealedUp",
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function RegisterPage({ searchParams }: Props) {
  const { error } = await searchParams;

  return (
    <AuthPageShell>
      <AuthMarketingPanel />
      <div className="flex flex-col justify-center bg-background px-5 py-8 safe-area-top md:px-10 md:py-12">
        <div className="mx-auto w-full max-w-md space-y-4">
          <AuthQueryAlert errorCode={error} />
          <AuthForm mode="register" />
          <p className="text-center text-sm text-muted">
            Já tens conta?{" "}
            <Link href="/login" className="link-brand">
              Entrar
            </Link>
          </p>
        </div>
      </div>
    </AuthPageShell>
  );
}