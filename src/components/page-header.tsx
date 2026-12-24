export function PageHeader({ title }: { title: string }) {
  return (
    <div className="page-hero-band -mx-4 mb-2 px-4 py-5 md:mx-0 md:mb-4 md:rounded-2xl md:px-5">
      <h1 className="page-title">{title}</h1>
    </div>
  );
}