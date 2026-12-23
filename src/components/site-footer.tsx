export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background px-4 py-6 text-center text-xs text-muted">
      <p>
        Dados de cartas e preços via{" "}
        <a
          href="https://rifthunt.com"
          className="link-brand"
          target="_blank"
          rel="noreferrer"
        >
          RiftHunt
        </a>{" "}
        (bulk API). Preços EUR Cardmarket em cache local — não é afiliação oficial
        Riot.
      </p>
    </footer>
  );
}