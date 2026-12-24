import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <a href="#content" className="skip-link">
        Saltar para o conteúdo
      </a>
      <main
        id="content"
        className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-16 text-center"
      >
        <h1 className="page-title">Página não encontrada</h1>
        <p className="mt-4 max-w-md text-muted">
          O endereço pode estar errado ou o conteúdo já não está disponível.
        </p>
        <Link href="/collection" className="btn-primary mt-8">
          Ir para a coleção
        </Link>
      </main>
    </>
  );
}