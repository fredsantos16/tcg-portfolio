# SealedUp — tokens de marca (web)

Resumo operacional do **Manual de Marca** (`3. Manual de Marca/ManualMarca_SealedUp.pdf`) para implementação na app. A fonte de verdade para assets é `docs/branding/`; ficheiros servidos pelo site estão em `public/brand/` e `public/icons/`.

## Cores (RGB / HEX)

| Nome | HEX | Uso na app (esquema creme — alinhado com sealedup.pt) |
|------|-----|------------------------------------------------------|
| **Off-White** | `#FFFBF3` | Fundo workspace (`--background`), `themeColor` PWA |
| **Dark Teal** | `#002D33` | Texto principal (`--foreground`), texto em CTAs tangerina/menta |
| **Teal** | `#036360` | Bordas fortes, links, foco, logótipo no header creme |
| **Aquamarine** | `#AEEDD5` | CTAs «menta» (`.btn-mint`), estados seleccionados, destaques sobre teal |
| **Tangerine** | `#FF7748` | Botões primários (`.btn-primary`) — **sempre** com texto Dark Teal |
| **Amber Flame** | `#FFB000` | Avisos (ex. scan sem visão), acentos pontuais |

Usar **apenas** estes valores em UI. Não substituir por cinzas genéricos (`zinc`) nem violeta de protótipo.

### Contraste (WCAG 2.2 AA)

- **Não** usar Off-White sobre Tangerine em texto de botão — usar **Dark Teal** (`--primary-foreground`).
- Campos: borda `--input-border` (64% teal + creme) + foco `ring` teal.
- Links (`.link-brand`): teal + **sublinhado** por defeito.
- Faixas resumo (`.summary-teal-band`): os títulos `.font-hero` herdam creme da faixa (contraste mínimo 6,88:1 nos extremos do gradiente). Rótulos em menta e foco em creme. Não fixar a cor nas classes de tipografia.
- Botões primários desativados: texto teal sobre fundo claro, sem reduzir a opacidade do texto.

### Combinações aprovadas (extrato)

- Logótipo **Dark Teal** sobre fundo **Off-White** — header da app autenticada.
- Logótipo **branco** sobre **Dark Teal** — painel auth / marketing.
- Faixa compacta teal + CTA menta para resumos (coleção, valor). A coleção vazia usa a ilustração `CardStack` em vez de repetir o logótipo.

## Tipografia

| Papel | Fonte (manual) | Implementação web |
|-------|----------------|-------------------|
| Primária (impacto) | **Tondu** (maiúsculas, tracking 0) | `next/font/local` — `public/fonts/tondu.woff2`, `.font-hero` / `.page-title` |
| Secundária | **Sofia Sans Bold** (maiúsculas, tracking −25) | `public/fonts/sofia/` — `.font-display` (17 px; rótulos de resumo 13 px) |
| Corpo | **Manrope** | `public/fonts/manrope/` — corpo e formulários |

### Tagline (login / registo)

**«Abre. Coleciona. Protege.»** — três linhas Tondu no painel teal; formulário em creme ao lado (desktop) ou abaixo (mobile).

## Logótipos

| Contexto | Ficheiro em `public/brand/` |
|----------|------------------------------|
| Header creme | `logo-dark-teal.svg`, `logo-mark-dark-teal.svg` |
| Painel auth (fundo teal) | `logo-white.svg`, `logo-mark-white.svg` |

## Favicon / PWA

Conjunto **Favicon_02** em `public/icons/`. `manifest.webmanifest`: `background_color` / `theme_color` **`#fffbf3`** (creme).

## Variáveis CSS

Definidas em `src/app/globals.css`. Largura máxima conteúdo: `--app-max-width: 72rem`. Preferir tokens Tailwind e classes utilitárias (`.btn-mint`, `.summary-teal-band`, `.field-label`).

## Atualização

Quando o manual ou assets em `docs/branding/` mudarem, actualizar este ficheiro, `public/brand/` / `public/icons/` e `globals.css` no mesmo PR.