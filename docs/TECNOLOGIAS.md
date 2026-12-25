# Tecnologias — explicação simples

Este documento descreve **com que ferramentas** a app é feita e **para quê**, sem precisares de ser programador.

## O que é a aplicação?

É um **site que se comporta como app no telemóvel** (PWA): guardas a tua coleção de cartas Riftbound, vês quanto vale em euros, partilhas com amigos do grupo e podes fotografar várias cartas de uma vez para as adicionar.

## Peças principais

### Next.js 15

É o “motor” do site. Organiza as páginas (coleção, amigos, scan) e os pedidos ao servidor. Corre num servidor Node ou num hosting compatível (ex.: Vercel).

Em produção e nos **deployments preview** da Vercel, o site ganha **HTTPS** — necessário para a câmara no telemóvel e para instalar a PWA. O passo-a-passo (variáveis, Supabase Auth, testes em branch sem merge) está em **`docs/DEPLOY_VERCEL.md`**.

### TypeScript

JavaScript com tipos — ajuda a evitar erros quando o projeto cresce. Todo o código da app está em TypeScript.

### Tailwind CSS

Sistema de estilos por classes utilitárias. Permite layout **mobile-first** (telemóvel primeiro), importante para a câmara no iPhone.

### Lucide React e Recharts

- **Lucide React** fornece os ícones da navegação, pesquisa e ações. Em `src/components/app-navigation.tsx`, cada destino associa um ícone ao seu texto. Os botões só com ícone têm um nome para leitores de ecrã.
- **Recharts** desenha o gráfico de Valor a partir dos registos diários. `src/lib/collection-summary.ts` calcula os totais e prepara o histórico. Os zeros anteriores ao primeiro valor positivo não desenham uma linha falsa; com um único valor, a página indica que falta outro dia para comparar.

### Supabase — Autenticação

Gere **quem entra** na app:

- **Magic link:** escreves o email, recebes um link, entras sem password inventada pela app.
- **Google:** botão «Continuar com Google» nas páginas Entrar e Registo. No **registo**, o código de convite é validado **antes** de abrir a Google (igual à regra do magic link).
- **Convite:** registo só com código válido; login (email ou OAuth) só para quem já tem perfil na app.

Não construímos login com passwords caseiras — é mais seguro usar Supabase. Configuração Google OAuth para o Frederico: **`docs/OAUTH_GOOGLE.md`**.

### PostgreSQL + Drizzle

- **PostgreSQL:** base de dados onde ficam cartas, preços, a tua coleção, amigos e convites.
- **Drizzle:** camada que descreve as tabelas em código e gera migrações (evolução da base de dados).

A ligação usa `DATABASE_URL` (string de conexão do Supabase).

### RiftHunt (API externa)

Importamos listas de cartas e preços EUR Cardmarket em bulk. A app guarda **cópia local** para pesquisa rápida e gráficos, e actualiza com sync diário.

### PWA (manifest)

Ficheiro `manifest.webmanifest` + ícone: no telemóvel podes “adicionar ao ecrã inicial” como uma app.

### Identidade visual (SealedUp)

Cores, tipografia e logótipos vêm do **manual de marca** em `docs/branding/`. Para desenvolver UI, usa **`docs/branding/TOKENS.md`** e `src/app/globals.css` (esquema **creme** + faixas teal, tokens `--brand-*`). Logótipos em `public/brand/` (variante **dark teal** no header, branco no auth); favicons em `public/icons/`. Fontes locais em `public/fonts/`: **Tondu**, **Sofia Sans**, **Manrope** (via `next/font/local` em `src/lib/fonts.ts`; compatível com `npm run dev` / Turbopack).

### Scan (mesa 2×3, câmara, OCR gratuito, OpenAI opcional)

Na página **Scan**:

- **Mesa 2×3:** grelha guiada na câmara (ou uma foto enviada); cada disparo gera **6 recortes** alinhados à grelha. Ideal para inventário rápido com cartas separadas na mesa.
- **Câmara ao vivo:** `getUserMedia` — captura carta a carta (1–6 por lote), útil ao abrir boosters.
- **Ficheiros:** galeria (2–6 imagens, uma carta por imagem).

Antes de **Analisar**, o browser corre **Tesseract.js** (OCR em inglês) em cada recorte e envia o texto ao servidor, que procura no catálogo (`searchText`). É **gratuito** (sem API cloud). Na confirmação revês o lote e ignoras células vazias.

Se existir `OPENAI_API_KEY`, o servidor ainda pode sugerir por visão quando não há texto legível. **Sem chave**, usas pesquisa manual nessas linhas.

## Como trabalhar no dia-a-dia

1. `npm install` ou `npm ci` — dependências (ver também **Setup local** no `README.md`).
2. `.env.local` — segredos e URLs (nunca vão para o Git).
3. `npm run dev` — site local em `http://localhost:3000`.
4. `npm run sync:catalog` — actualiza cartas e preços (ou `POST /api/sync` em produção).
5. `npm test` — usa o executor de testes do Node.js com `tsx` para verificar os cálculos com exemplos conhecidos, sem tocar em contas ou cartas reais.

### Vercel (hosting)

A Vercel compila o projeto (`npm run build`) e serve cada push/PR. **Não** agendamos sync na Vercel (o cron nativo não envia o segredo `x-sync-secret`). O **scan** em produção usa a câmara do telemóvel e OCR **no browser** (Tesseract) — sem API extra na Vercel; só `OPENAI_API_KEY` se quiseres fallback por visão. Configuração detalhada: **`docs/DEPLOY_VERCEL.md`**.

### GitHub Actions (grátis)

- **CI:** nos pedidos de integração para `main` e alterações nessa branch, corre lint, typecheck, testes e build (sem secrets reais).
- **Sync diário:** chama a app em produção (`APP_URL` nos secrets) com o header `x-sync-secret` — ver `README.md` e `docs/DEPLOY_VERCEL.md`.

Mais contexto de produto: `docs/project-context.md`.