# Início de sessão com Google e Apple (Supabase)

Guia para o **Frederico** configurar OAuth na **TCG Portfolio** (SealedUp). A app usa Supabase Auth: botões **Continuar com Google** / **Continuar com Apple** em `/login` e `/registo`, além do magic link.

**Produção:** https://tcg-portfolio-ebon.vercel.app

---

## Resumo do fluxo na app

| Página | OAuth | Convite |
|--------|--------|---------|
| **Entrar** (`/login`) | Google ou Apple | Não — só contas com perfil na base de dados |
| **Registo** (`/register`) | Google ou Apple | **Obrigatório** — o campo convite tem de estar preenchido antes do OAuth; o servidor valida o código antes de redirecionar |
| Magic link | Igual ao anterior | Registo exige convite |

Depois do fornecedor, o browser volta a:

```text
https://<a-tua-app>/auth/callback?mode=login|register&invite=<CODE>
```

O handler (`src/app/auth/callback/route.ts`) troca o código por sessão (cookies SSR), valida convite em `mode=register`, cria perfil e usa o convite — como no magic link.

**Sem convite válido no registo:** a sessão é fechada e o utilizador vê erro em `/register?error=invite`.

---

## Checklist no dashboard (ordem sugerida)

### A. Supabase — Authentication → URL Configuration

1. **Site URL:** `https://tcg-portfolio-ebon.vercel.app` (ou domínio customizado).
2. **Redirect URLs** (allow list):
   - `http://localhost:3000/**`
   - `https://tcg-portfolio-ebon.vercel.app/**`
   - `https://*-<slug-conta-vercel>.vercel.app/**` (previews; o slug é o da **conta/equipa** Vercel, não o nome do projecto)

### B. Supabase — Authentication → Providers

#### Google

1. Activar **Google**.
2. Copiar **Client ID** e **Client Secret** da Google Cloud (passo C).
3. Guardar.

#### Apple

1. Activar **Apple**.
2. Preencher **Services ID**, **Secret Key** (conteúdo do ficheiro `.p8`), **Key ID**, **Team ID** (passo D).
3. Em Apple, o **Return URL** do Services ID tem de ser o callback do **Supabase**, não o da app Next.js:
   - Supabase → Authentication → Providers → Apple → copiar o **Redirect URL** (formato `https://<project-ref>.supabase.co/auth/v1/callback`).
4. Guardar.

### C. Google Cloud Console

1. [Google Cloud Console](https://console.cloud.google.com/) → projeto (criar se necessário).
2. **APIs & Services → OAuth consent screen** — tipo **External**, domínio `vercel.app` / domínio próprio, emails de teste se em modo Testing.
3. **Credentials → Create credentials → OAuth client ID** — tipo **Web application**.
4. **Authorized JavaScript origins** (opcional para este fluxo server-side):
   - `https://tcg-portfolio-ebon.vercel.app`
   - `http://localhost:3000`
5. **Authorized redirect URIs** — incluir:
   - `https://<project-ref>.supabase.co/auth/v1/callback` (obrigatório — callback Supabase)
   - Se testares previews com OAuth: confirma que o Supabase aceita o wildcard; não é preciso listar cada preview na Google se o redirect for sempre Supabase.
6. Colar Client ID / Secret no Supabase (passo B).

### D. Apple Developer (Sign in with Apple na **web**)

Requer conta **Apple Developer** paga.

1. **Certificates, Identifiers & Profiles → Identifiers**
   - **App ID** (se ainda não existir) com capability **Sign In with Apple**.
2. Criar **Services ID** (tipo Services IDs):
   - Descrição e identificador (ex. `pt.sealedup.tcgportfolio.web`).
   - Activar **Sign In with Apple** → Configure:
     - **Primary App ID:** o App ID acima.
     - **Domains and Subdomains:** `tcg-portfolio-ebon.vercel.app` (e domínio customizado futuro).
     - **Return URLs:** o URL exacto do Supabase `https://<project-ref>.supabase.co/auth/v1/callback`.
3. **Keys** → criar chave com **Sign In with Apple**;
   - Guardar **Key ID**;
   - Descarregar `.p8` **uma vez** — gera o client secret no Supabase (o painel Supabase explica o JWT; podes usar a ferramenta do dashboard).
4. Anotar **Team ID** (canto superior direito do portal Developer).
5. No Supabase Apple provider: Services ID, Team ID, Key ID, secret gerado a partir do `.p8`.

**Nota:** Apple na web não substitui a configuração iOS nativa; aqui só precisas do **Services ID** ligado ao domínio HTTPS da Vercel.

### E. Vercel — variáveis de ambiente

Em **Production**:

| Variável | Valor |
|----------|--------|
| `NEXT_PUBLIC_APP_URL` | `https://tcg-portfolio-ebon.vercel.app` (sem `/` final) |

Em **Preview**: **não** definir `NEXT_PUBLIC_APP_URL` (a app usa o `origin` do pedido; ver `docs/DEPLOY_VERCEL.md`).

OAuth usa o mesmo `redirectTo` que o magic link (`src/lib/auth-callback-url.ts`).

---

## Verificação manual

1. `/login` → **Continuar com Google** → `/collection` (conta existente).
2. `/register` com convite inválido → OAuth desactivado / erro no servidor.
3. `/register` com convite válido → Google ou Apple → perfil criado → `/collection`.
4. Google/Apple em conta nova via `/login` → `/register?error=no_profile` (sem perfil).
5. Magic link continua a funcionar.

---

## Referências no código

| Ficheiro | Função |
|----------|--------|
| `src/app/api/auth/oauth/route.ts` | Inicia OAuth; valida convite no registo |
| `src/app/auth/callback/route.ts` | Sessão + convite + perfil |
| `src/components/auth-oauth-buttons.tsx` | UI PT-PT |
| `src/lib/auth-callback-url.ts` | URLs de callback partilhados |

Mais deploy geral: [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md).