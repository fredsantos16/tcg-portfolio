"use client";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-3">
      <h1 className="page-title">Não foi possível abrir esta página</h1>
      <p className="text-sm text-muted">
        Ocorreu um erro ao carregar o conteúdo. Podes tentar de novo ou voltar à
        coleção.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-mint" onClick={() => reset()}>
          Tentar de novo
        </button>
        <a href="/collection" className="btn-ghost inline-flex min-h-11 items-center">
          Ir para a coleção
        </a>
      </div>
    </div>
  );
}
