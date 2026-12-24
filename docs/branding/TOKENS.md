# SealedUp — tokens de marca (web)

Resumo operacional do **Manual de Marca** (`3. Manual de Marca/ManualMarca_SealedUp.pdf`) para implementação na app. A fonte de verdade para assets é `docs/branding/`; ficheiros servidos pelo site estão em `public/brand/` e `public/icons/`.

## Cores (RGB / HEX)

| Nome | HEX | Uso na app (dark UI) |
|------|-----|----------------------|
| **Dark Teal** | `#002D33` | Fundo principal (`--background`), `themeColor` |
| **Teal** | `#036360` | Bordas, superfícies elevadas, navegação hover |
| **Aquamarine** | `#AEEDD5` | Texto secundário, links, estados de sucesso |
| **Off-White** | `#FFFBF3` | Texto principal (`--foreground`) |
| **Tangerine** | `#FF7748` | Botões primários (CTA), destaques |
| **Amber Flame** | `#FFB000` | Acentos pontuais (badges, gráficos) |

Usar **apenas** estes valores em UI. Não substituir por cinzas genéricos (`zinc`) nem violeta de protótipo.

### Combinações aprovadas (extrato)

- Logótipo **branco** sobre fundo **Dark Teal** — cabeçalho da app.
- Logótipo **Aquamarine** ou **branco** sobre **Dark Teal** / navy.
- Evitar logótipo sobre fundos ruidosos ou que prejudiquem leitura.

## Tipografia

| Papel | Fonte (manual) | Implementação web |
|-------|----------------|-------------------|
| Primária (impacto) | **Tondu** (maiúsculas, tracking 0) | `next/font/local` — `public/fonts/tondu.woff2`, variável `--font-tondu`, classes `.font-hero` / `.page-title` |
| Secundária | **Sofia Sans Bold** (maiúsculas, tracking −25) | `next/font/google` — classe `.font-display` |
| Corpo | **Manrope Regular** (minúsculas, tracking 0) | `next/font/google` — corpo e formulários |

Pacote local de referência: `docs/branding/11. Fontes Gratuitas/` (OFL). **Tondu** servida em `public/fonts/tondu.woff2` (licença de marca).

### Tagline (login / auth)

Variante sticker do manual: **«Abre. Coleciona. Protege.»** — aquamarine sob o logótipo nas páginas de entrada.

## Logótipos

| Contexto | Ficheiro em `public/brand/` | Origem |
|----------|------------------------------|--------|
| Cabeçalho (fundo escuro) | `logo-white.svg` | `1. Logos/.../Logo Principal/Branco/` |
| Marca compacta | `logo-mark-white.svg` | `1. Logos/.../Variacao_01/Branco/` |

### Fazer

- Usar SVG/PNG oficiais sem alterar proporções.
- Respeitar zona de segurança (margem ≈ altura da letra “S”).
- Escolher variante de cor conforme contraste do fundo.

### Não fazer

- Esticar, rodar, sombras ou efeitos não aprovados.
- Mudar cores do logótipo fora da paleta.
- Colocar sobre imagens que impeçam leitura.

## Favicon / PWA

Conjunto **Favicon_02** em `public/icons/` + `public/favicon.ico` + `public/apple-touch-icon.png`.  
`manifest.webmanifest` e metadados em `src/app/layout.tsx` devem apontar para estes paths.

## Variáveis CSS

Definidas em `src/app/globals.css` (`--brand-*`, `--background`, `--primary`, etc.). Componentes devem preferir tokens Tailwind (`bg-background`, `text-link`, `bg-primary`, `border-border`, …) em vez de cores hardcoded.

## Atualização

Quando o manual ou assets em `docs/branding/` mudarem, actualizar este ficheiro, `public/brand/` / `public/icons/` e `globals.css` no mesmo PR.