export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-800 bg-zinc-950 px-4 py-6 text-center text-xs text-zinc-400">
      <p>
        Dados de cartas e preços via{" "}
        <a
          href="https://rifthunt.com"
          className="text-violet-300 underline-offset-2 hover:underline"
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