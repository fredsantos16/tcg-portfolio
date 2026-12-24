export function SiteFooter() {
  return (
    <footer className="footer-above-tabs safe-area-bottom border-t border-border bg-background px-4 py-6 text-center text-xs text-muted md:mb-0">
      <p className="mb-2 overflow-safe">
        <a
          href="https://sealedup.pt"
          className="link-brand"
          target="_blank"
          rel="noreferrer"
        >
          Loja SealedUp
        </a>
        {" · "}
        TCG selado e acessórios
      </p>
      <p className="overflow-safe mx-auto max-w-xl">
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