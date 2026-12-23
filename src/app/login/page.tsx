import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { SiteFooter } from "@/components/site-footer";

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-100">
      <div className="flex flex-1 flex-col justify-center px-4 py-10">
        <AuthForm mode="login" />
        <p className="mx-auto mt-4 max-w-md text-center text-sm text-zinc-400">
          Novo?{" "}
          <Link href="/register" className="text-violet-300 hover:underline">
            Registo com convite
          </Link>
        </p>
      </div>
      <SiteFooter />
    </div>
  );
}