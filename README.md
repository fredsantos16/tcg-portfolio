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

- **Stack:** Next.js 15 (App Router), TypeScript, Tailwind, ESLint, Drizzle + Postgres, Supabase Auth (magic link; Google configurável no dashboard Supabase).
- **Catálogo:** script/API de sync com [RiftHunt bulk API](https://api.rifthunt.com/bulk/cards) + preços EUR Cardmarket em cache (`price_snapshots`).
- **Convites:** registo só com código (`invites`); login para utilizadores existentes.
- **Coleção:** pesquisa, +/- quantidades, totais EUR (trend).
- **Portfolio:** gráfico simples a partir de `user_portfolio_snapshots`.
- **Amigos:** código de amigo, ver coleção read-only.
- **Scan MVP:** várias imagens / câmara, reconhecimento opcional (`OPENAI_API_KEY`), confirmação em lote.
- **Docs PT:** `docs/TECNOLOGIAS.md`, `docs/project-context.md`.
- **Marca SealedUp:** assets em `docs/branding/`; **`docs/branding/TOKENS.md`** é a referência obrigatória para toda a UI (ver também `preferences.md` na biblioteca do projeto Cursor).

## Próximos passos (Frederico)

1. Criar projeto **Supabase** (EU se possível).
2. Copiar `.env.example` → `.env.local` e preencher URL, anon key e `DATABASE_URL`. Em **Project URL** use só a raiz do projeto (ex. `https://xyz.supabase.co`); **não** incluas `/rest/v1` nem outros caminhos — a app valida isto ao criar o cliente Supabase e falha com erro explícito se a URL tiver path.
3. Aplicar migrações: `npm run db:migrate` (ou `db:push` em dev).
4. Criar convites: `npx tsx scripts/seed-invite.ts [CODE] [maxUses] [note]`.
5. Sync inicial: `npm run sync:catalog` (ou `POST /api/sync` com header `x-sync-secret`).
6. Supabase Auth: activar Email (magic link); opcional Google OAuth.
7. Agendar sync diário (cron externo → `/api/sync`).

## Scripts

| Comando | Uso |
|--------|-----|
| `npm run dev` | Desenvolvimento |
| `npm run lint` / `typecheck` | Qualidade |
| `npm run sync:catalog` | Import RiftHunt → DB |
| `npm run db:migrate` | Migrações Drizzle |

## Atribuição

Dados de cartas e preços via **RiftHunt** (ver rodapé da app).