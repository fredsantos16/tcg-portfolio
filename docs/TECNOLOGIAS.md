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

### Scan (foto da mesa, câmara, deteção de cartas, OCR gratuito, OpenAI opcional)

Na página **Scan**:

- **Mesa:** o botão «Fotografar mesa» abre a **câmara nativa** do telemóvel (foto em resolução máxima, ~12 MP). Espalhas até 6 cartas, com um pequeno espaço entre elas, e a app encontra-as sozinha. Alternativa: câmara ao vivo com grelha 2×3.
- **Câmara ao vivo:** `getUserMedia` com um contorno de carta; captura carta a carta (1–6 por lote), útil ao abrir boosters.
- **Ficheiros:** galeria (2–6 imagens, uma carta por imagem).

**Deteção automática das cartas — OpenCV.js, gratuito, no telemóvel:** OpenCV é a biblioteca de referência de visão computacional; a versão JavaScript (`@techstark/opencv-js`, ~3,4 MB) só é descarregada na página de scan. Em `src/lib/scan/card-detection.ts`:

1. reduz a foto, realça o contraste local (CLAHE — ajuda nas mesas escuras) e encontra as arestas (Canny);
2. procura contornos com 4 cantos e a proporção de uma carta (744×1039); cartas encostadas que aparecem como um bloco são divididas;
3. se encontrou só a moldura dourada interior (borda preta da carta sobre mesa escura), alarga até ao bordo real;
4. **endireita** cada carta (transformação de perspectiva) para o formato oficial — a partir daqui as zonas do nome e do número estão sempre no mesmo sítio.

A geometria pura (cantos, perspetiva, divisão, ordem de leitura) está em `src/lib/scan/card-quad.ts`. Na câmara ao vivo, cada contorno é recortado com 15 % de margem e a carta é procurada lá dentro; se não houver carta (célula vazia), fica o recorte simples. A foto da mesa aparece com as cartas encontradas contornadas e numeradas.

**Nota técnica:** o OpenCV.js menciona módulos só de Node (`fs`, `path`, `crypto`); `next.config.ts` substitui-os por um módulo vazio no browser.

**Nota técnica 2:** o objeto do OpenCV.js tem um método `then`, por isso o JavaScript confunde-o com uma *Promise* e, ao carregá-lo, ficava a "esperar por ele" para sempre — a página congelava. `src/lib/scan/opencv-runtime.ts` retira esse `then` antes de o entregar ao resto da app; o carregamento só começa quando o browser está livre (`requestIdleCallback`), para não interromper a câmara.

**Leitura (OCR) — Tesseract.js, gratuito, no telemóvel:** em cada carta lê só duas zonas (`src/lib/scan/card-regions.ts`): a **faixa do nome** e o **número de coleção** no canto inferior esquerdo («OGN · 124/298»). Cada zona é ampliada e passada a preto e branco (`src/lib/scan/image-preprocess.ts`); o número é lido como uma linha com só letras, dígitos e «/». Uma célula com pouco detalhe é marcada como vazia. Se a carta estiver de pernas para o ar (a caixa de texto clara fica em cima), é rodada antes de ler.

**Reconhecimento no servidor** (`src/lib/scan/card-match.ts`):

1. **Número de coleção** → impressão exacta (no catálogo RiftHunt, `OGN 124/298` = `ogn-124-298`). Promos que repetem o número de outro set (`opp-083-167` ≡ `rad-083-167`) só ganham se o código do set lido for o da promo.
2. **Nome aproximado** → compara com os ~1 500 nomes do catálogo (distância de edição). ≥ 85 % = reconhecida; 70–85 % = «possível, confirma»; abaixo disso não sugere nada.
3. **OpenAI** (só se existir `OPENAI_API_KEY`) → último recurso, com os mesmos limiares.

Na confirmação cada carta mostra o estado (pelo número, pelo nome com %, a confirmar, não reconhecida, célula vazia), a foto ao lado da imagem do catálogo e a pesquisa manual para corrigir. Células vazias ficam ignoradas automaticamente.

Para testar estas regras sem câmara nem base de dados: `npm test` (`tests/scan-*.test.ts`).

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