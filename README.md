# TCG Portfolio — Riftbound (MVP)

PWA privada para o grupo do Frederico: coleção **Riftbound**, valor em **EUR**, amigos (só leitura) e sessões de **scan** multi-carta.

## Repositório

| Remoto | URL | Notas |
|--------|-----|--------|
| **GitHub (fonte de verdade)** | https://github.com/fredsantos16/tcg-portfolio | Repositório **privado**; desenvolvimento e deploy a partir daqui. |
| Origin (draft temporário) | https://origin.cursor.com/git/frederico-santos/tmp-a457f8e4de55188b.git | Rascunho Cursor/Origin usado para o MVP inicial; manter só como histórico até arquivar. |

Branch principal: **`main`** (MVP fundacional). Branch de feature histórica: **`cursor/riftbound-mvp-8b88`**.

**Não usar** o repo `sealed-up` — é outro produto (Eleventy / Shopify selados).

## O que já funciona

- **Stack:** Next.js 15 (App Router), TypeScript, Tailwind, ESLint, Drizzle + Postgres, Supabase Auth (magic link, Google OAuth com convite no registo).
- **Catálogo:** script/API de sync com [RiftHunt bulk API](https://api.rifthunt.com/bulk/cards) + preços EUR Cardmarket em cache (`price_snapshots`).
- **Convites:** registo só com código (`invites`); login para utilizadores existentes.
- **Coleção:** pesquisa e scan, grelha/lista, quantidades, valor estimado e cartas únicas. Versões Normal/Foil e edições com o mesmo `oracleId` contam uma vez nas únicas; sem esse identificador, usa-se `printingId`.
- **Valor:** distingue coleção vazia, preços indisponíveis e estimativa parcial. O histórico começa no primeiro valor positivo; compara os dois últimos registos diários quando ambos têm valor positivo. A variação inclui alterações de quantidade, não só de preço.
- **Amigos:** copiar ou partilhar o código e consultar mutuamente as coleções em modo de leitura. O menu de conta está no avatar.
- **Scan:** modo **Mesa 2×3** (uma foto → 6 cartas), câmara ao vivo carta a carta (1–6 por lote), ou ficheiros (2–6); confirmação em lote. **Fase 1 de precisão (concluída):**
  - o recorte é exactamente o que o contorno mostra no ecrã (mapeamento `object-fit: cover` + dimensões reais da câmara, incluindo iPhone em retrato) e as guias têm a forma de uma carta;
  - **OCR gratuito** no browser (Tesseract) só nas zonas úteis: faixa do nome e número de coleção («OGN · 124/298»), ampliadas e binarizadas;
  - reconhecimento no servidor: **número de coleção primeiro** (impressão exacta), depois **nome aproximado com confiança** e limiares; OpenAI opcional (`OPENAI_API_KEY`) como último recurso;
  - estados honestos por carta: reconhecida pelo número / pelo nome (com %) / possível — confirma / não reconhecida / célula vazia (ignorada automaticamente). Texto ilegível nunca aparece como sugestão.
- **Docs PT:** `docs/TECNOLOGIAS.md`, `docs/project-context.md`, `docs/DEPLOY_VERCEL.md` (deploy HTTPS).
- **Marca SealedUp:** esquema UI **creme** (workspace) + faixas teal, Tondu/Sofia/Manrope; **`docs/branding/TOKENS.md`** e `src/app/globals.css`.

## Próximas verificações da interface

- Confirmar a partilha nativa e a barra inferior num iPhone físico.
- Comparar os totais de uma coleção real antes e depois da sincronização diária, incluindo cartas sem preço.
- **Scan Fase 1 no iPhone:** testar Mesa 2×3 e câmara ao vivo com cartas reais em sleeves e afinar os limiares (`src/lib/scan/card-match.ts`, `src/lib/scan/card-regions.ts`) com os resultados.

## Próximos passos

- **Scan Fase 2 — detecção automática da carta:** encontrar os contornos de cada carta na foto (OpenCV.js) e corrigir a perspectiva, para não depender de encaixar as cartas nos contornos; ajuda também cartas full-art, onde o nome não está na faixa habitual.
- **Scan Fase 3 (opcional):** comparar a imagem com as imagens do catálogo (hash perceptual ou embeddings) para foils e cartas com texto ilegível.

## Configuração inicial

1. Criar projeto **Supabase** (EU se possível).
2. Copiar `.env.example` → `.env.local` e preencher URL, anon key e `DATABASE_URL`. Em **Project URL** use só a raiz do projeto (ex. `https://xyz.supabase.co`); **não** incluas `/rest/v1` nem outros caminhos — a app valida isto ao criar o cliente Supabase e falha com erro explícito se a URL tiver path.
3. Aplicar migrações: `npm run db:migrate` (ou `db:push` em dev).
4. Criar convites: `npx tsx scripts/seed-invite.ts [CODE] [maxUses] [note]`.
5. Sync inicial: `npm run sync:catalog` (ou `POST /api/sync` com header `x-sync-secret`).
6. Supabase Auth: activar Email (magic link) e Google — ver [`docs/OAUTH_GOOGLE.md`](docs/OAUTH_GOOGLE.md).
7. Agendar sync diário — ver secção [Sync automático do catálogo](#sync-automático-do-catálogo) (GitHub Actions recomendado).

## Setup local (passo a passo)

Depois de criares o projeto **Supabase** e preencheres o `.env.local` a partir de `.env.example`:

```bash
# 1. Dependências
npm ci

# 2. Segredo para POST /api/sync e para o workflow diário (guarda o valor)
openssl rand -base64 32
# Cola o output em SYNC_SECRET no .env.local e mais tarde nos secrets do GitHub (produção).

# 3. Esquema na base de dados
npm run db:migrate

# 4. Convite para o primeiro registo (exemplo para o grupo)
npm run seed:invite -- FRIENDS2025 20 "Grupo Frederico"

# 5. Import inicial do catálogo RiftHunt
npm run sync:catalog

# 6. Servidor de desenvolvimento
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000): usa **Registar** com o código `FRIENDS2025`, ou **Login** (magic link) se já tiveres conta.

Variáveis mínimas no `.env.local`:

| Variável | Onde obter |
|----------|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Idem |
| `DATABASE_URL` | Supabase → Database → **Transaction pooler** `:6543?pgbouncer=true` na Vercel; ver [`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md#21-database_url-postgres--drizzle--checklist-frederico) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` em dev |
| `SYNC_SECRET` | Output de `openssl rand -base64 32` |

Opcional: `OPENAI_API_KEY` para sugestões de visão no ecrã de confirmação do scan.

## Deploy Vercel

Para testar no telemóvel (HTTPS, câmara, PWA) sem depender de `localhost`:

1. Segue o guia **[`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md)** — import do GitHub, variáveis de ambiente (espelho de `.env.example`), Supabase Auth (produção + wildcard preview), secrets `APP_URL` / `SYNC_SECRET` no GitHub.
2. **Preview sem merge:** faz deploy de um branch de scan via PR ou deployment manual na Vercel; ver secção 5 do guia.
3. **Scan em produção:** câmara (HTTPS) + **OCR no browser** (Tesseract.js) — **não** precisas de variáveis novas na Vercel; `OPENAI_API_KEY` continua opcional para hints de visão.
4. O sync diário mantém-se no **GitHub Actions** — não uses Vercel Cron para `/api/sync`.

## Sync automático do catálogo

O endpoint `POST /api/sync` exige o mesmo valor que `SYNC_SECRET`, via cabeçalho **`x-sync-secret`** ou `Authorization: Bearer <SYNC_SECRET>` (ver `src/app/api/sync/route.ts`).

### GitHub Actions (recomendado)

O workflow [`.github/workflows/sync-catalog.yml`](.github/workflows/sync-catalog.yml) corre **diariamente** (04:00 UTC) e pode ser disparado manualmente (**Actions → Sync catalog (daily) → Run workflow**).

No repositório GitHub → **Settings → Secrets and variables → Actions**, cria:

| Secret | Exemplo | Uso |
|--------|---------|-----|
| `APP_URL` | `https://o-teu-app.vercel.app` | URL pública da app **sem** barra final |
| `SYNC_SECRET` | (o mesmo que na Vercel/env de produção) | Enviado no header `x-sync-secret` |

Garante que `SYNC_SECRET` está definido nas variáveis de ambiente do deploy (ex.: Vercel).

### Vercel Cron

O [cron nativo da Vercel](https://vercel.com/docs/cron-jobs) chama apenas o URL do path — **não envia** `x-sync-secret`. Por isso **não** incluímos `vercel.json` com cron para `/api/sync`; usa o workflow GitHub acima ou outro scheduler que possa fazer `POST` com o cabeçalho.

Alternativa local/script: `npm run sync:catalog` (usa `DATABASE_URL` diretamente, sem HTTP).

## CI (GitHub Actions)

Em cada push/PR para `main`, [`.github/workflows/ci.yml`](.github/workflows/ci.yml) executa `npm ci`, `lint`, `typecheck`, `test` e `build` com variáveis placeholder (sem secrets reais).

## Scripts

| Comando | Uso |
|--------|-----|
| `npm run dev` | Desenvolvimento |
| `npm run lint` / `typecheck` | Qualidade |
| `npm test` | Totais, cartas únicas, histórico e scan (geometria, leitura OCR, limiares de matching), sem precisar de base de dados |
| `npm run sync:catalog` | Import RiftHunt → DB |
| `npm run db:migrate` | Migrações Drizzle |

## Atribuição

Dados de cartas e preços via **RiftHunt** (ver rodapé da app).