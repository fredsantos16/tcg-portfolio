export function SiteFooter() {
  return (
    <footer className="footer-above-tabs app-container flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-5 text-center text-xs leading-relaxed text-muted md:justify-between">
      <p>
        <a
          href="https://sealedup.pt"
          className="link-brand"
          target="_blank"
          rel="noreferrer"
        >
          Loja SealedUp
        </a>
      </p>
      <p className="overflow-safe">
        Dados via{" "}
        <a
          href="https://rifthunt.com"
          className="link-brand"
          target="_blank"
          rel="noreferrer"
        >
          RiftHunt
        </a>
        {" · "}Preços Cardmarket em EUR · Sem afiliação à Riot Games
      </p>
    </footer>
  );
}