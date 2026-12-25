type Props = {
  hint?: string;
  fromCallback?: boolean;
};

export function DatabaseUnavailableMessage({ hint, fromCallback }: Props) {
  return (
    <div className="space-y-3">
      <h1 className="page-title">Base de dados indisponível</h1>
      <p className="text-sm text-danger">
        {hint ??
          "O servidor não conseguiu carregar o teu perfil. Isto costuma ser DATABASE_URL em falta ou incorrecta na Vercel."}
      </p>
      {fromCallback ? (
        <p className="text-sm text-muted">
          O login com Google funcionou, mas a app não ligou ao Postgres. Vê{" "}
          <code className="rounded bg-surface px-1 text-xs">docs/DEPLOY_VERCEL.md</code>{" "}
          (secção DATABASE_URL).
        </p>
      ) : null}
      <p className="text-sm text-muted">
        Tenta{" "}
        <a href="/collection" className="underline">
          recarregar
        </a>{" "}
        daqui a um minuto. Se persistir, confirma as variáveis de ambiente e que as
        migrações Drizzle foram aplicadas na base de dados de produção.
      </p>
    </div>
  );
}