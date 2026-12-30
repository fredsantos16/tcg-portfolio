# Início de sessão com Google (Supabase)

Guia para o **Frederico** configurar **Google OAuth** na **TCG Portfolio** (SealedUp). A app mostra **Continuar com Google** em `/login` e `/register`, além do magic link.

**Produção:** https://tcg-portfolio-ebon.vercel.app

---

## Resumo do fluxo na app

| Página | Google | Convite |
|--------|--------|---------|
| **Entrar** (`/login`) | Sim | Não — só contas com perfil na base de dados |
| **Registo** (`/register`) | Sim | **Obrigatório** — o campo convite e o **nome** têm de estar preenchidos antes do OAuth; o servidor valida os dois antes de redirecionar |
| Magic link | Igual ao anterior | Registo exige convite |

Depois da Google, o browser volta a:

```text
https://<a-tua-app>/auth/callback?mode=login|register&invite=<CODE>
```

O handler (`src/app/auth/callback/route.ts`) troca o código por sessão (cookies SSR), valida convite em `mode=register`, cria perfil com o nome escolhido e usa o convite — como no magic link. O nome do Google não substitui o nome escrito no formulário.

**Sem convite válido no registo:** a sessão é fechada e o utilizador vê erro em `/register?error=invite`.

---

## Checklist no dashboard (ordem sugerida)

### A. Supabase — Authentication → URL Configuration

1. **Site URL:** `https://tcg-portfolio-ebon.vercel.app` (ou domínio customizado).
2. **Redirect URLs** (allow list):
   - `http://localhost:3000/**`
   - `https://tcg-portfolio-ebon.vercel.app/**`
   - `https://*-<slug-conta-vercel>.vercel.app/**` (previews; o slug é o da **conta/equipa** Vercel, não o nome do projecto)

### B. Supabase — Authentication → Providers → Google

1. Activar **Google**.
2. Colar **Client ID** e **Client Secret** da Google Cloud (passo C).
3. Guardar.

### C. Google Cloud Console

1. [Google Cloud Console](https://console.cloud.google.com/) → projeto (criar se necessário).
2. **APIs & Services → OAuth consent screen** — tipo **External**, domínio `vercel.app` / domínio próprio, emails de teste se em modo Testing.
3. **Credentials → Create credentials → OAuth client ID** — tipo **Web application**.
4. **Authorized JavaScript origins** (opcional para este fluxo server-side):
   - `https://tcg-portfolio-ebon.vercel.app`
   - `http://localhost:3000`
5. **Authorized redirect URIs** — incluir:
   - `https://<project-ref>.supabase.co/auth/v1/callback` (obrigatório — callback Supabase)
6. Colar Client ID / Secret no Supabase (passo B).

### D. Vercel — variáveis de ambiente

Em **Production**:

| Variável | Valor |
|----------|--------|
| `NEXT_PUBLIC_APP_URL` | `https://tcg-portfolio-ebon.vercel.app` (sem `/` final) |

Em **Preview**: **não** definir `NEXT_PUBLIC_APP_URL` (a app usa o `origin` do pedido; ver `docs/DEPLOY_VERCEL.md`).

OAuth usa o mesmo `redirectTo` que o magic link (`src/lib/auth-callback-url.ts`).

---

## Verificação manual

1. `/login` → **Continuar com Google** → `/collection` (conta existente).
2. `/register` com convite inválido → Google desactivado / erro no servidor.
3. `/register` com convite válido → Google → perfil criado → `/collection`.
4. Google com conta nova via `/login` → `/register?error=no_profile` (sem perfil).
5. Magic link continua a funcionar.

---

## Referências no código

| Ficheiro | Função |
|----------|--------|
| `src/app/api/auth/oauth/route.ts` | Inicia OAuth Google; valida convite no registo |
| `src/app/auth/callback/route.ts` | Sessão + convite + perfil |
| `src/components/auth-oauth-buttons.tsx` | Botão Google (PT-PT) |
| `src/lib/auth-callback-url.ts` | URLs de callback partilhados |

Mais deploy geral: [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md).

---

## Anexo (futuro): Sign in with Apple

A interface **não** expõe Apple — requer conta **Apple Developer** paga e configuração extra na web.

Se mais tarde quiseres activar na app:

1. Repor botão na UI e `provider: "apple"` na API (commit futuro).
2. Supabase → Providers → Apple (Services ID, Team ID, Key ID, secret `.p8`).
3. Apple Developer → **Services ID** com Sign in with Apple: domínio Vercel + **Return URL** = `https://<project-ref>.supabase.co/auth/v1/callback` (não o URL da app Next.js).

Até lá, deixa o provider Apple **desactivado** no Supabase.