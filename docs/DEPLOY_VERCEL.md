# Deploy na Vercel (HTTPS para telemóvel)

Guia para alojar a **TCG Portfolio** na [Vercel](https://vercel.com) com HTTPS (câmara no iPhone/Android, PWA). O repositório é privado em GitHub: [fredsantos16/tcg-portfolio](https://github.com/fredsantos16/tcg-portfolio).

**Importante:** este projeto **não** usa Vercel Cron para `/api/sync`. O sync diário do catálogo faz-se via **GitHub Actions** com o header `x-sync-secret` (ver [README](../README.md#sync-automático-do-catálogo)).

---

## Pré-requisitos

- Conta Vercel ligada ao GitHub (acesso ao repo `tcg-portfolio`).
- Projeto **Supabase** já criado, com migrações aplicadas (`npm run db:migrate`) e pelo menos um convite (`npm run seed:invite`).
- Sync inicial do catálogo já feito uma vez (local `npm run sync:catalog` ou `POST /api/sync` após deploy) e assinaturas da arte calculadas (`npm run sync:fingerprints`) para o scan por imagem.

---

## 1. Importar o projeto (primeira vez)

1. [Vercel Dashboard](https://vercel.com/dashboard) → **Add New…** → **Project**.
2. **Import** `fredsantos16/tcg-portfolio` (autoriza o GitHub se pedido).
3. Framework: **Next.js** (deteção automática).
4. **Root Directory:** raiz do repo (default).
5. **Build Command:** `npm run build` (default).
6. **Install Command:** `npm ci` (recomendado; ou `npm install`).
7. **Node.js:** 22.x (alinhar com [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — em **Project Settings → General → Node.js Version** escolhe **22.x**).
8. **Não** acrescentes cron ao `vercel.json` para `/api/sync` — não envia `x-sync-secret` e não substitui o workflow GitHub. O `vercel.json` do repo só fixa a **região das funções em Dublin (`dub1`)**, junto à base de dados Supabase (`eu-west-1`); sem isso a Vercel usa Washington (`iad1`) e cada consulta atravessa o Atlântico.

Antes do primeiro deploy de produção, configura as variáveis da secção 2 (podes guardar e fazer deploy depois).

---

## 2. Variáveis de ambiente na Vercel

Em **Project → Settings → Environment Variables**, espelha [`.env.example`](../.env.example).

| Variável | Ambiente(s) | Sensível | Notas |
|----------|-------------|----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | não | Só a raiz do projeto (ex. `https://xyz.supabase.co`), **sem** `/rest/v1`. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production, Preview | não | Supabase → Project Settings → API. |
| `DATABASE_URL` | Production, Preview | **sim** | URI Postgres para Drizzle no servidor — ver **secção 2.1** (Supabase pooler ou Neon). |
| `SYNC_SECRET` | Production, Preview | **sim** | Mesmo valor que no secret GitHub `SYNC_SECRET`. Gera com `openssl rand -base64 32`. |
| `NEXT_PUBLIC_APP_URL` | **Production apenas** | não | URL pública **sem** barra final, ex. `https://tcg-portfolio.vercel.app`. |
| `OPENAI_API_KEY` | Production, Preview (opcional) | **sim** | Só se quiseres hints de visão no scan; a app funciona sem. |

### Por que `NEXT_PUBLIC_APP_URL` só em Production?

O magic link usa (`src/app/api/auth/magic-link/route.ts`):

```text
emailRedirectTo = NEXT_PUBLIC_APP_URL ?? origin do pedido
```

- Em **produção**, defines o URL fixo do site.
- Em **preview**, **não** defines `NEXT_PUBLIC_APP_URL` no scope Preview (senão os links no email iriam sempre para produção). Com o fallback `origin`, o redirect segue o URL do deployment preview **desde que** o Supabase autorize esse URL (wildcards abaixo).

> Se definires variáveis com scope **“All Environments”**, o preview herda `NEXT_PUBLIC_APP_URL` de produção — evita isso para esta variável.

### Build na Vercel

O `npm run build` precisa das variáveis acima no momento do build (como no CI). Sem `NEXT_PUBLIC_SUPABASE_*`, o build falha ao pré-renderizar páginas que usam o cliente Supabase.

### 2.1 `DATABASE_URL` (Postgres / Drizzle) — checklist Frederico

A app usa **Drizzle + `postgres` (postgres.js)** em funções serverless na Vercel (`src/db/index.ts`). O **login Google** pode funcionar (Supabase Auth) e mesmo assim a app falhar ao carregar `profiles` se `DATABASE_URL` estiver errada ou em falta — vês nos logs Vercel `Failed query: select … from profiles` e, sem este PR, o digest opaco do Next.

| Passo | Acção |
|-------|--------|
| 1 | Vercel → **Project → Settings → Environment Variables** → confirma **`DATABASE_URL`** em **Production** e **Preview** (sensível). |
| 2 | **Supabase (recomendado para este MVP):** Dashboard → **Project Settings → Database → Connection string** → escolhe **URI**. Para Vercel usa o **Transaction pooler** (porta **6543**), não a ligação directa `:5432` em serverless. |
| 3 | Cola a URI com **`?pgbouncer=true`** (modo transaction) no fim. Exemplo de forma (substitui password e host reais): `postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?pgbouncer=true` |
| 4 | Se a URI não incluir `sslmode=`, a app força SSL para hosts `*.supabase.co` / `*.supabase.com` — mantém a password correcta na string. |
| 5 | **Migrações:** na máquina local (ou CI) com a mesma base, corre `npm run db:migrate` apontando a essa `DATABASE_URL` — a tabela `profiles` tem de existir. |
| 6 | **Neon (alternativa):** usa a connection string **pooled** do dashboard Neon (não a directa de desenvolvimento), com SSL. O mesmo cliente Drizzle funciona; evita pooler session mode em lambdas. |
| 7 | Depois do deploy: login Google → `/collection` deve carregar a grelha (ou “Perfil em falta” se contas novas). Se a DB falhar, a UI mostra **Base de dados indisponível** (não digest) e o URL pode ter `?db=unavailable`. |

**Não confundir:**

- `NEXT_PUBLIC_SUPABASE_URL` → API Auth (OAuth, cookies).
- `DATABASE_URL` → Postgres para perfis, coleção, preços, etc.

**Teste rápido após alterar env:** novo deployment (redeploy) na Vercel — variáveis só aplicam em builds/deployments novos.

---

## 3. Supabase Auth — Site URL e Redirect URLs

No Supabase: **Authentication → URL Configuration**.

### Site URL

Define para o URL de **produção** (fallback quando não há redirect explícito):

```text
https://<o-teu-dominio-vercel>.vercel.app
```

(ou domínio customizado, quando existir.)

### Redirect URLs (allow list)

Inclui callbacks da app (`/auth/callback` troca o código OAuth/magic link — ver `src/app/auth/callback/route.ts`):

| URL / padrão | Uso |
|--------------|-----|
| `http://localhost:3000/**` | Desenvolvimento local |
| `https://<produção-exata>/auth/callback` | Produção (recomendado path exacto) ou `https://<produção>/**` |
| `https://*-<team-or-account-slug>.vercel.app/**` | Previews Vercel (wildcards Supabase) |

O `<team-or-account-slug>` é o **slug da conta ou equipa** na Vercel (não o nome do projecto). Exemplos de URLs preview:

- `https://tcg-portfolio-git-cursor-scan-mesa-grid-ocr-04f1-fredsantos16.vercel.app/auth/callback`

Documentação oficial: [Supabase — Redirect URLs (Vercel previews)](https://supabase.com/docs/guides/auth/redirect-urls#vercel-preview-urls).

### Google OAuth

A app expõe Google em `/api/auth/oauth` e volta a `/auth/callback` com `mode` e `invite` (registo).

| Onde | O que configurar |
|------|------------------|
| **Supabase** | Activar Google; Redirect URLs da secção acima |
| **Google Cloud** | OAuth client Web → redirect `https://<project-ref>.supabase.co/auth/v1/callback` |
| **Vercel** | `NEXT_PUBLIC_APP_URL` em Production = `https://tcg-portfolio-ebon.vercel.app` |

Guia completo passo a passo (PT): **[`docs/OAUTH_GOOGLE.md`](OAUTH_GOOGLE.md)** (Apple só como anexo futuro — sem botão na UI).

---

## 4. GitHub Actions — secrets após o URL de produção

Quando souberes o URL final de produção:

**GitHub → repositório → Settings → Secrets and variables → Actions**

| Secret | Valor |
|--------|--------|
| `APP_URL` | URL de produção **sem** `/` final (ex. `https://tcg-portfolio.vercel.app`) |
| `SYNC_SECRET` | **Idêntico** ao `SYNC_SECRET` na Vercel |

O workflow [`.github/workflows/sync-catalog.yml`](../.github/workflows/sync-catalog.yml) faz `POST {APP_URL}/api/sync` com header `x-sync-secret` e depois `POST {APP_URL}/api/sync/fingerprints` em lotes (`maxDuration` 60 s cada, prazo interno de 40 s, um lote falhado é repetido até 3 vezes) até `remaining` chegar a 0.

Teste manual: **Actions → Sync catalog (daily) → Run workflow** (após primeiro deploy e sync).

---

## 5. Deploy **preview** para testar scan no telemóvel (sem merge)

Branch de feature exemplo: **`cursor/scan-mesa-grid-ocr-04f1`** (Mesa 2×3 + câmara ao vivo). **Não** é obrigatório fazer merge para testar.

### Opção A — Preview automático (recomendado)

1. Abre um **Pull Request** para `main` a partir de `cursor/scan-mesa-grid-ocr-04f1` (ou outro branch de scan).
2. A Vercel cria um **Preview Deployment** por push (se o projecto já estiver ligado ao repo).
3. No PR ou em **Vercel → Deployments**, abre o link `*.vercel.app`.
4. No telemóvel usa esse HTTPS para câmara e PWA.

### Opção B — Deploy só de um branch

1. **Vercel → Project → Deployments**.
2. Menu **⋯** → **Create Deployment** (ou push directo ao branch no GitHub).
3. Escolhe branch `cursor/scan-mesa-grid-ocr-04f1` e faz deploy.

### Checklist preview + auth

- Variáveis `NEXT_PUBLIC_SUPABASE_*`, `DATABASE_URL`, `SYNC_SECRET` em **Preview**.
- **Sem** `NEXT_PUBLIC_APP_URL` em Preview (ver secção 2).
- Wildcard Supabase `https://*-<slug>.vercel.app/**` configurado.
- Registo/login na preview: mesmo convite e base Supabase que produção (é o mesmo backend).

---

## 6. PWA e HTTPS

- O manifest está em `public/manifest.webmanifest` (ligado em `src/app/layout.tsx`). **Não há variáveis de ambiente específicas para PWA.**
- `theme_color` / `background_color`: creme `#fffbf3` (ver `docs/branding/TOKENS.md`).
- **HTTPS** na Vercel é obrigatório para APIs de câmara fiáveis no telemóvel; `localhost` em dev é excepção.
- “Adicionar ao ecrã inicial” usa o mesmo URL do deployment (produção ou preview).

---

## 7. O que **não** está neste repo

| Item | Motivo |
|------|--------|
| `vercel.json` com cron `/api/sync` | Cron Vercel não envia `x-sync-secret` — ver README. |
| Deploy automático por este doc | Credenciais Vercel são do Frederico; só config no dashboard. |
| Merge de branches de scan | Decisão de PR à parte; previews testam sem merge. |

---

## 8. Verificação rápida pós-deploy

1. Abre `/login` — sem erro `config` na query (middleware precisa de `NEXT_PUBLIC_SUPABASE_*`).
2. Magic link ou OAuth → volta a `/auth/callback` → `/collection` (sem digest; se a DB falhar, mensagem explícita e `?db=unavailable`).
3. `POST /api/sync` com `x-sync-secret` (workflow GitHub ou `curl`) → HTTP 2xx.
4. `/scan` no telemóvel com HTTPS — permissão de câmara.

---

## Referências no código

| Tópico | Ficheiro |
|--------|----------|
| Redirect magic link | `src/app/api/auth/magic-link/route.ts` |
| Início OAuth | `src/app/api/auth/oauth/route.ts` |
| URLs callback partilhados | `src/lib/auth-callback-url.ts` |
| Callback Auth | `src/app/auth/callback/route.ts` |
| Sync protegido | `src/app/api/sync/route.ts`, `src/app/api/sync/fingerprints/route.ts` (segredo em `src/lib/sync/sync-auth.ts`) |
| Env exemplo | `.env.example` |
| CI / build local | `.github/workflows/ci.yml` |

Mais contexto técnico: [`docs/TECNOLOGIAS.md`](TECNOLOGIAS.md) e [`README.md`](../README.md).