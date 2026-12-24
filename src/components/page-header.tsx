export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-6">
      <h1 className="page-title max-w-full break-words [overflow-wrap:anywhere]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-2 max-w-2xl text-sm text-muted">{subtitle}</p>
      ) : null}
    </header>
  );
}