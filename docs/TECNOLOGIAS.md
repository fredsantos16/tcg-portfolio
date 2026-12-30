# Tecnologias — explicação simples

Este documento descreve **com que ferramentas** a app é feita e **para quê**, sem precisares de ser programador.

## O que é a aplicação?

É um **site que se comporta como app no telemóvel** (PWA): guardas a tua coleção de cartas Riftbound, vês quanto vale em euros, partilhas com amigos do grupo, marcas partidas no separador **Play** e podes fotografar várias cartas de uma vez para as adicionar. Na **Coleção** a caixa de texto pesquisa as cartas que já tens. Com texto, um **X** dentro da caixa limpa a pesquisa (`src/components/collection-manager.tsx`); o botão só mostra o X e o nome para leitores de ecrã é **Limpar pesquisa**. **Adicionar carta** abre a pesquisa do catálogo. Podes filtrar por TCG (Todos ou Riftbound). Edição e tipo ficam no botão **Filtros** (`src/components/collection-filter-controls.tsx`); um chip pequeno aparece só quando um desses filtros está activo. O valor estimado dessa página segue o filtro de TCG. Sem edição, a lista ordena-se pelo preço unitário; com uma edição, pelo número de coleção. Os battlefields landscape aparecem em molduras ao alto: `src/components/card-art-image.tsx` mede a moldura, troca a largura com a altura da imagem e roda a arte 90° para se ver a carta inteira, sem recorte. Battlefields que o catálogo já publica ao alto não rodam. Na pesquisa, cada sugestão mostra a imagem, o nome e o set com o número de coleção (`OGN 196/298`), lidos do catálogo local (`set_code`, `collector_number` e `riftbound_id`). Sem número, a linha de baixo continua a ser o set como antes. As cópias iguais juntam-se num cartão (2 normal + 1 foil = 3). O preço no cartão é o de uma carta, da versão mais cara que tens. Por baixo aparece o desempenho por carta, por exemplo `+0,42€ (+8%)`. As cartas que já tinhas quando isto começou ficam sem essa linha até adicionares uma cópia nova. Tocas na carta para veres as versões, o mesmo preço e desempenho, e um gráfico pequeno só com os acabamentos que o catálogo diz que existem. O **Valor** tem outro filtro, só para esse ecrã. Mostra o valor de hoje, a variação desse valor e o desempenho: o trend de hoje comparado com o trend do dia em que cada cópia entrou. O gráfico alterna entre **Valor** e **Desempenho**.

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
- **Recharts** desenha o gráfico de Valor e o gráfico pequeno no detalhe da carta, a partir de `price_snapshots`. `src/lib/collection-summary.ts` calcula os totais e prepara o histórico de valor. `src/lib/collection-performance.ts` calcula o desempenho: cada cópia guarda o trend do dia em que entrou (`collection_holding_events`); ao sair, sai a cópia mais antiga. As cópias que já existiam recebem o trend do dia em que esta regra começou. No cartão da Coleção, `tileUnitPerformance` mostra esse desempenho **por carta** (`+0,42€ (+8%)`) e ignora as cópias antigas de referência, para não aparecer um 0 % falso. `src/lib/collection-groups.ts` junta as cópias da mesma impressão e ordena pelo preço unitário da versão mais cara que se tem. `src/lib/collection-filters.ts` pesquisa a coleção, aplica os filtros de edição e tipo, e quando há uma edição escolhida ordena pelo número de coleção e pelo `riftboundId`. O gráfico do detalhe ignora acabamentos que o catálogo não tem, mesmo que a Cardmarket traga um preço. Os zeros anteriores ao primeiro valor positivo não desenham uma linha falsa; com um único valor, a página indica que falta outro dia para comparar. O filtro de TCG da Coleção vive só nessa página; o do Valor vive só no Valor.

### Navegação (telemóvel e computador)

No computador as quatro áreas estão no topo; no telemóvel há uma **barra inferior** com Coleção, Valor, Play e Scan (`src/components/app-navigation.tsx`). **Amigos** e **Ajuda** estão no menu do avatar da conta. A Ajuda (`/ajuda`) explica Coleção, Valor, Play, Scan e o ecrã principal, em linguagem simples. Os dois sítios usam links reais do Next.js (`Link`). O destaque segue só o endereço da página: não há um estado “a carregar” separado na barra, nem um ecrã de espera que possa ficar preso. A página de destino aparece quando o servidor termina. As consultas à base de dados e a leitura da sessão têm um prazo; se não acabarem, a página mostra um aviso para tentar de novo. Valor lê primeiro o total da coleção e só depois o histórico, porque na Vercel há uma ligação de cada vez. A barra inferior é colocada directamente no `body` para o Safari não a “prender” dentro do conteúdo. No Scan a câmara ao vivo fecha no momento em que tocas noutra tab, e a pré-visualização fica acima da barra, para o vídeo não tapar os botões.

### Supabase — Autenticação

Gere **quem entra** na app:

- **Magic link:** escreves o email, recebes um link, entras sem password inventada pela app.
- **Google:** botão «Continuar com Google» nas páginas Entrar e Registo. No **registo**, o código de convite é validado **antes** de abrir a Google (igual à regra do magic link).
- **Convite:** registo só com código válido; login (email ou OAuth) só para quem já tem perfil na app.

Não construímos login com passwords caseiras — é mais seguro usar Supabase. Configuração Google OAuth para o Frederico: **`docs/OAUTH_GOOGLE.md`**.

### PostgreSQL + Drizzle

- **PostgreSQL:** base de dados onde ficam cartas, preços, a tua coleção, amigos, convites e as partidas do Play (`play_matches`, `play_match_games`, `play_match_points`).
- **Drizzle:** camada que descreve as tabelas em código e gera migrações (evolução da base de dados). O Play precisa da migração `0005_play_matches`. A `0006_play_untimed_matches` permite gravar `time_limit_seconds` = 0.

A ligação usa `DATABASE_URL` (string de conexão do Supabase).

### RiftHunt (API externa)

Importamos listas de cartas e preços EUR Cardmarket em bulk. A app guarda **cópia local** para pesquisa rápida e gráficos, e actualiza com sync diário. A pesquisa do catálogo em **Adicionar carta** (`/api/printings/search`) devolve esses campos já gravados; `src/lib/printings/search-collector-label.ts` monta a etiqueta `OGN 196/298` sem pedir dados novos à RiftHunt. A página da Coleção lê também `collector_number`, `riftbound_id` e `rarity` para a ordem por edição e o filtro Promo.

### PWA (manifest)

Ficheiro `manifest.webmanifest` + ícone: no telemóvel podes “adicionar ao ecrã inicial” como uma app. Os passos estão na Ajuda, secção `#ecra-principal`. No iPhone: Partilhar → Adicionar ao ecrã principal; no iOS 26 deixa **Abrir como app** ligada; depois abre pelo ícone. No Android (Chrome): menu → Instalar app, ou Adicionar ao ecrã principal. No computador, instalar é opcional: o botão de ecrã inteiro da partida já pode esconder a barra do browser. Um site **não** consegue esconder a barra do iPhone com a Fullscreen API.

Na primeira visita ao Play, num telemóvel ainda no browser, `src/lib/home-screen-hint.ts` decide se mostra o cartão curto (`shouldShowAutomaticHomeScreenHint`). **Percebi** grava `sealedup.play.homeScreenHintDismissed` no `localStorage` deste dispositivo, sem ligar à conta. Com essa marca, o cartão automático fica escondido. O cartão também não aparece se `display-mode` for `standalone` ou `fullscreen`, ou se o iPhone indicar `navigator.standalone`.

### Play (marcador de partidas)

No separador **Play** o ecrã inicial (`src/components/play/play-hub.tsx`) abre em **Jogar**: **Nova partida**, ou **Continuar partida** se houver uma a meio neste dispositivo. **Jogar** e **Estatísticas** formam um controlo segmentado no mesmo trilho (`.play-tablist` em `src/app/globals.css`): o activo fica a menta e o inactivo mantém texto teal, para os dois parecerem botões. As partidas recentes ficam por baixo (`src/components/play/play-history.tsx`): cada cartão fechado tem uma pastilha **Vitória**, **Derrota** ou **Empate**, as legends, o resultado em jogos e a data. Tocar abre os battlefields, a pastilha de cada jogo e a ordem dos pontos. O registo e as análises estão no separador **Estatísticas**. O filtro de legend é um botão compacto (`PlayLegendSelector`): mostra **Todas** ou o nome escolhido; tocar abre a lista, com **Todas** primeiro e depois as legends já jogadas. Escolher uma opção fecha a lista e recalcula o ecrã. Escape ou um toque fora também fecham a lista. O selector começa em **Todas**. Só o Riftbound marca pontos por agora; `solePlayableGame()` em `src/lib/games.ts` salta o picker enquanto houver um único jogo jogável. Quando entrar um segundo jogo, o picker volta a ler `GAME_SLUGS`.

A configuração (`src/components/play/play-setup.tsx`) vai por passos: formato e tempo, legends, battlefields, quem começa. O formato por defeito é **Best of 3** (`DEFAULT_PLAY_FORMAT` em `src/lib/play/types.ts`); **Best of 1** continua disponível. Os quatro passos no topo são texto de progresso, numa linha, e não se tocam. O tempo por ronda é um campo de texto (`src/lib/play/time-limit.ts`): pode ficar vazio enquanto se escreve, e só no **Continuar** se valida. **Vazio** ou **0** desliga o relógio; com relógio, aceita 5 a 180 minutos. `src/components/play/play-name-picker.tsx` só mostra a lista de nomes depois de focares o campo ou pesquisares, e mostra o catálogo completo com scroll. Cada jogador escolhe uma legend e um battlefield (`REQUIRED_BATTLEFIELDS_PER_PLAYER`). Depois da escolha, a pesquisa e a lista escondem-se; remover o nome escolhido volta a mostrar o picker. Entre jogos do Best of 3 o picker segue a mesma regra. A validação do histórico (`src/lib/play/validate-saved.ts`) continua a aceitar partidas antigas com 1 a 3 battlefields por jogador. As opções de formato e de quem começa usam botões com contorno (`.play-choice`), para se verem mesmo antes de estarem seleccionadas.

A lógica da partida está em `src/lib/play/match.ts`: 8 pontos no jogo normal, Hold/Conquer/Ability, pergunta do Conquer aos 7, undo por lado (`canUndoSide` / `undoSideAction`), Best of 3, empate combinado (pedido + aceitação) e fecho depois do tempo (vantagem de 2 ganha; 1 ou igualdade empata o jogo). Cada lado só anula o próprio último ponto, e só se esse ponto ainda for o mais recente; também pode cancelar a própria pergunta de Conquer aos 7 ou o próprio pedido de empate. Um jogo ganho depois do tempo pode ficar abaixo de 8. Depois de um jogo empatado no Best of 3, a partida fecha: mais vitórias ganham; vitórias iguais gravam empate. O relógio está em `src/lib/play/clock.ts`: desce até zero e depois mostra o tempo extra com `+`. Depois do zero continua-se a marcar; não há contagem de turnos extra. Com tempo 0 a partida não tem relógio: `createMatch` guarda 0 em vez de voltar aos 60 minutos, o ecrã esconde o relógio e o jogo só acaba aos 8 ou por empate combinado. A validação do histórico aceita partidas com 0 segundos e continua a aceitar as partidas já guardadas. As estatísticas estão em `src/lib/play/stats.ts`. O registo é ao nível da partida (`V-D-E`). O win rate é vitórias / (vitórias + derrotas); empates não entram e, sem partidas decididas, o valor é `—`. Legends e matchups usam o resultado da partida. Battlefields e primeiro/segundo usam cada jogo: battlefields desse jogo, quem começou nesse jogo e o vencedor desse jogo. Os teus battlefields separam-se em dois rankings (primeiro e segundo); os do adversário usam o win rate do jogo. Jogos sem quem começou ficam de fora desses cortes. Melhor e pior só olham para linhas com pelo menos 3 amostras decididas; a lista completa continua visível. Os pontos destacam o tipo que mais marcas e mostram percentagens; o adversário fica numa linha à parte. A validação do histórico (`src/lib/play/validate-saved.ts`) aceita vitória sem 8 quando houve vantagem de 2, e empate da partida depois de um jogo empatado. O ecrã da partida é `src/components/play/play-scorer.tsx`. Durante o jogo, o cartão Dark Teal do adversário ocupa a metade de cima, rodado 180° para o outro jogador, e o cartão Aquamarine ocupa a metade de baixo. Se quem começa ficou definido, os cartões mostram **1st** e **2nd**; se ficou por definir, mantêm **Tu** e **Adversário**. Cada cartão tem os botões de ponto, o total, **Anular** e **Pedir empate**. No meio, o relógio está rodado para o interior (`rotate(-90deg)`) para os dois jogadores; as duas filas de bolas H/C/A ficam direitas, alinhadas à direita, e a bola nova entra à esquerda. Com tempo 0 o relógio some e ficam as filas e **Jogo N**. Os battlefields não se mostram durante o jogo. Depois do tempo aparece **Terminar jogo**. O menu da partida (`src/components/play/play-match-menu.tsx`) fica no topo: **Sair** pergunta **Pausar** (a partida fica neste dispositivo) ou **Abandonar** (confirma e descarta, sem histórico). `src/lib/play/leave.ts` decide o que acontece à partida em cada caso. O ecrã inteiro fica no topo. `src/lib/page-fullscreen.ts` (`canRequestPageFullscreen`) só pede ecrã inteiro quando o browser tem `requestFullscreen` ou `webkitRequestFullscreen` e `fullscreenEnabled` (ou o equivalente webkit) é verdadeiro. Se o pedido falhar, o ícone não finge que entrou em ecrã inteiro. No iPhone, onde isso não está disponível, o botão abre a mesma explicação curta do cartão, com ligação a `/ajuda#ecra-principal`. **Percebi** só esconde o cartão automático da primeira visita. O passo do Best of 3 entre jogos e o ecrã de fim/guardar ficam direitos, para quem segura o telemóvel. Ao terminar, a app grava a partida em `POST /api/play/matches`. Sem a migração `0005_play_matches`, o Play mostra que falta o esquema e pede `npm run db:migrate`. A `0006_play_untimed_matches` troca a regra da base de dados: o tempo pode ser 0. Sem essa migração, uma partida sem relógio falha ao gravar. O Drizzle envolve o erro do Postgres numa mensagem `Failed query`; a classificação lê também a causa (por exemplo `relation "play_matches" does not exist`) e trata isso como esquema em falta.

Os nomes de legends e battlefields vêm do catálogo (`printings.card_type`). Se o catálogo ainda não tiver esses tipos, usa-se a lista em `src/lib/play/riftbound-names.ts`.

### Identidade visual (SealedUp)

Cores, tipografia e logótipos vêm do **manual de marca** em `docs/branding/`. Para desenvolver UI, usa **`docs/branding/TOKENS.md`** e `src/app/globals.css` (esquema **creme** + faixas teal, tokens `--brand-*`). Logótipos em `public/brand/` (variante **dark teal** no header, branco no auth); favicons em `public/icons/`. Fontes locais em `public/fonts/`: **Tondu**, **Sofia Sans**, **Manrope** (via `next/font/local` em `src/lib/fonts.ts`; compatível com `npm run dev` / Turbopack).

### Scan (foto da mesa, câmara, deteção de cartas, OCR gratuito, OpenAI opcional)

Na página **Scan**:

- **Mesa:** o botão «Fotografar mesa» abre a **câmara nativa** do telemóvel (foto em resolução máxima, ~12 MP). Espalhas até 6 cartas, com 1–2 cm entre elas, e a app encontra-as sozinha. Resulta melhor numa superfície lisa de uma só cor, com luz uniforme e o telemóvel perto (a Mesa mostra estas dicas). Alternativa: câmara ao vivo com grelha 2×3.
- **Câmara ao vivo:** `getUserMedia` com um contorno de carta; captura carta a carta (1–14 por lote, até ao tamanho de um booster), útil ao abrir boosters — não és obrigado a scannear todas as cartas.
- **Ficheiros:** galeria (2–14 imagens, uma carta por imagem).
- **Envio para análise:** ao carregar em **Analisar**, o telemóvel lê o nome e o número (OCR) e só depois prepara as imagens para o servidor (`src/lib/scan/scan-upload.ts` e `scan-upload-browser.ts`). Cada carta segue em JPEG, no máximo com a largura oficial (744 px), e a qualidade desce se o lote ainda ficar grande. Isto é preciso porque a Vercel recusa pedidos acima de **4,5 MB** e respondia em texto simples; o ecrã mostrava «Resposta inesperada do servidor.» com 13 fotos da câmara ao vivo. O reconhecimento pela imagem no servidor reduz a carta a 372×519, por isso esta compressão chega. Se o pedido falhar, a mensagem distingue lote demasiado grande, sessão expirada e servidor indisponível.

**Deteção automática das cartas — OpenCV.js, gratuito, no telemóvel:** OpenCV é a biblioteca de referência de visão computacional; a versão JavaScript (`@techstark/opencv-js`, ~3,4 MB) só é descarregada na página de scan. Em `src/lib/scan/card-detection.ts`:

1. **Arestas em 3 versões da foto.** A foto é reduzida (800 px) e vista de três maneiras: em cinzento, pela **saturação** (a arte e as molduras têm cor, a mesa e as sombras não) e com a **iluminação compensada** (divide-se pela foto muito desfocada, o que tira sombras e luz desigual). Em cada uma encontram-se as arestas (Canny) com dois desfoques que apagam a textura da mesa.
2. **Candidatas.** Cada contorno fechado vira um quadrilátero com a proporção de uma carta (744×1039, com pouca tolerância — assim a caixa de texto ou a arte sozinhas não passam). Quando uma ruga do pano ou uma sombra se cola a um canto (um «espigão»), uma versão «aparada» do contorno também é avaliada. Cartas encostadas que aparecem como um bloco são divididas.
3. **Verificação pelo conteúdo.** Uma junta de mosaico também forma um rectângulo do tamanho de uma carta — mas por dentro é lisa. Cada candidata só fica se tiver **detalhe por dentro**, **arestas nos 4 lados** e **contraste com a mesa** à volta; recebe uma pontuação e ficam as melhores sem sobreposição.
4. **Contorno exterior.** Se o que ficou foi a moldura dourada interior (borda preta sobre mesa escura), alarga até ao bordo real, usando a orientação da carta para saber que lado tem a borda mais larga.
5. **Afinação.** Na foto em maior resolução (1600 px), cada lado é ajustado à aresta onde a borda preta da carta encontra a mesa mais clara (ignorando a moldura interior e as cartas vizinhas); os cantos passam a ser os cruzamentos desses lados.
6. **Endireitar e pôr ao alto.** Cada carta é endireitada (transformação de perspectiva) para o formato oficial. `src/lib/scan/card-orientation.ts` compara a caixa de texto **branca** (em baixo = ao alto). Essa caixa pode falhar: numa foil invertida, o brilho da arte fica em baixo e parece texto branco. Por isso `orientCardFilesByRulesText` lê sempre o texto das regras a 0° e a 180° e só roda a carta quando um dos lados produz claramente mais letras. Se a leitura for fraca, mantém a orientação visual. É o que corrige cartas como Sabotage ou Sett, The Boss.

A geometria pura (cantos, perspetiva, divisão, escolha por pontuação, ordem de leitura) está em `src/lib/scan/card-quad.ts`. Na câmara ao vivo, cada contorno é recortado com 15 % de margem e a carta é procurada lá dentro; se não houver carta (célula vazia), fica o recorte simples. A foto da mesa aparece com as cartas encontradas contornadas e numeradas.

**Teste com fotos reais:** `tests/fixtures/scan-photos/` tem 6 fotos tiradas no iPhone e um ficheiro `ground-truth.json` com os 4 cantos de cada carta **marcados à mão**. O teste `tests/scan-real-photos.test.ts` corre a deteção nessas fotos e falha se uma carta desaparecer, se aparecer uma caixa a mais ou se os cantos se afastarem demasiado. Para ler as fotos em Node usa-se o **sharp** (biblioteca de imagem rápida, a mesma que o Next.js usa para otimizar imagens; também é usada no servidor para o reconhecimento pela imagem, abaixo). Quem mudar a deteção vê logo se melhorou ou piorou.

**Nota técnica:** o OpenCV.js menciona módulos só de Node (`fs`, `path`, `crypto`); `next.config.ts` substitui-os por um módulo vazio no browser.

**Nota técnica 2:** o objeto do OpenCV.js tem um método `then`, por isso o JavaScript confunde-o com uma *Promise* e, ao carregá-lo, ficava a "esperar por ele" para sempre — a página congelava. `src/lib/scan/opencv-runtime.ts` retira esse `then` antes de o entregar ao resto da app; o carregamento só começa quando o browser está livre (`requestIdleCallback`), para não interromper a câmara.

**Leitura (OCR) — Tesseract.js, gratuito, no telemóvel:** em cada carta lê só duas zonas (`src/lib/scan/card-regions.ts`): a **faixa do nome** e o **número de coleção** no canto inferior esquerdo («OGN · 124/298»). Cada zona é ampliada e passada a preto e branco (`src/lib/scan/image-preprocess.ts`); o número é lido como uma linha com só letras, dígitos e «/». Uma célula com pouco detalhe é marcada como vazia. Se a carta estiver de pernas para o ar (a caixa de texto branca fica em cima), é rodada antes de ler. Antes da **Foto** aparecer, o texto das regras é lido a 0° e a 180° em todas as cartas, porque a caixa branca pode enganar-se numa foil; a imagem fica na orientação em que esse texto se lê claramente, e a identificação continua a poder tentar os dois sentidos. Num battlefield seguro ao alto o texto fica de lado: se a leitura a 90° for claramente melhor, a foto **não** é rodada 180°. Se o número portrait falhar, o OCR tenta o battlefield deitado (nome e número nas zonas landscape).

**Reconhecimento pela imagem — assinatura da arte, gratuito, no servidor** (`src/lib/scan/art-fingerprint.ts`): em vez de ler texto, compara-se o **desenho**. Da metade de cima de cada carta (a arte) tira-se uma «impressão digital» pequena:

- **Formas:** a arte reduzida a 32×32 em cinzento passa por uma transformada (DCT, a mesma ideia da compressão JPEG) e guardam-se 63 sins/nãos — «esta zona é mais clara ou mais escura do que a média?». Duas fotos da mesma arte dão quase os mesmos sins/nãos, mesmo com luz diferente ou ligeiramente desfocadas.
- **Cores:** a arte dividida em 6×4 zonas, com a proporção de vermelho e verde de cada uma (independente do brilho).
- **Distância** = quantos sins/nãos diferem + 2 × a diferença das cores. 0 = idênticas; a carta certa costuma ficar abaixo de 15, as erradas acima.

As imagens oficiais passam por `src/lib/scan/art-fingerprint-server.ts`: o sharp corrige a orientação EXIF e, se a carta for landscape (battlefield 1038×744), roda-a 90° no sentido dos ponteiros do relógio **antes** de a reduzir a 372×519. Sem essa rotação a arte era esmagada e o scan confundia battlefields com unidades. A foto de um battlefield seguro ao alto já vem portrait e compara-se nessa orientação; a consulta continua a tentar 180°, o que cobre os dois sentidos em que se pode segurar a carta.

As assinaturas das ~1 760 impressões oficiais são calculadas uma vez pelo sync (`src/lib/sync/art-fingerprints.ts`, rota `POST /api/sync/fingerprints`, script `npm run sync:fingerprints`) e guardadas na coluna `printings.art_fingerprint` (cada lote numa só escrita, com um prazo rígido para caber nos 60 s de uma função da Vercel) como texto curto (`v2.<hash>.<cores>`, 115 caracteres). Se a RiftHunt trocar a imagem de uma carta, a assinatura é recalculada. A versão `v2` invalida as assinaturas `v1` (incluindo as dos battlefields esmagados): em produção é preciso correr `npm run sync:fingerprints` outra vez, ou esperar pelo sync diário, antes de o scan por imagem dos battlefields ser de confiança.

No scan, o servidor (`src/lib/scan/art-fingerprint-server.ts`, com o **sharp**) recebe cada carta endireitada, calcula 54 assinaturas — a janela da arte ligeiramente deslocada e com 3 tamanhos (o contorno detetado pode estar uns % ao lado), nos dois sentidos (foils viradas) — e compara-as com o catálogo inteiro em poucos milissegundos (`src/lib/scan/art-match.ts`). Impressões do mesmo nome com a mesma arte (reimpressões em promos) ficam juntas e é escolhida a do set original.

**Decisão no servidor** (`src/lib/scan/card-match.ts`, `resolveScanMatch`):

1. **Número de coleção** → impressão exacta (no catálogo RiftHunt, `OGN 124/298` = `ogn-124-298`). Promos que repetem o número de outro set (`opp-083-167` ≡ `rad-083-167`) só ganham se o código do set lido for o da promo. Se a arte disser claramente outra carta e o nome não confirmar o número, passa a «Qual destas é?».
2. **Arte** → aceite sozinha quando a distância é ≤ 16 **e** a carta seguinte (com outro nome) está pelo menos 4 mais longe; ou quando está ≤ 16 e o OCR, mesmo com dúvidas, aponta o mesmo nome.
3. **Nome aproximado** → compara com os ~1 500 nomes do catálogo (distância de edição). ≥ 85 % = reconhecida; 70–85 % = «possível, confirma»; abaixo disso não sugere nada. Quando o nome é lido, é a arte que escolhe a impressão (normal, alternate art, Showcase…).
4. **Sem certeza** → até 3 cartas diferentes para escolher (arte até distância 22 + sugestão do OCR).
5. **OpenAI** (só se existir `OPENAI_API_KEY`) → último recurso, com os mesmos limiares.

Os limiares foram afinados com as fotos reais (`tests/scan-image-match-real-photos.test.ts` corre o caminho completo — deteção, recorte, JPEG, assinaturas — contra o catálogo inteiro guardado em `tests/fixtures/scan-catalog-art.json`).

No passo **Confirmar lote** (`src/components/scan-confirm-batch.tsx`) as cartas com identificação forte (número, nome ou imagem) entram no lote sem confirmação individual — uma **faixa-resumo** (`.summary-teal-band`) resume prontas vs «a rever»; carregas **Tudo certo — adicionar N cartas** no fundo (fixo acima da tab bar). **Lote parcial** suportado. **Ignorar** / **Corrigir** / **«Qual destas é?»**. **Normal/Foil** só quando `printings.catalog_finishes` (sync do campo `finishes` do RiftHunt) inclui **os dois** — não quando a Cardmarket tem preços espúrios em cartas só-foil. Default: único acabamento do catálogo. Depois: **Ver coleção** ou **Escanear outra mesa**.

Para testar estas regras sem câmara nem base de dados: `npm test` (`tests/scan-*.test.ts`).

## Como trabalhar no dia-a-dia

1. `npm install` ou `npm ci` — dependências (ver também **Setup local** no `README.md`).
2. `.env.local` — segredos e URLs (nunca vão para o Git).
3. `npm run dev` — site local em `http://localhost:3000`.
4. `npm run sync:catalog` — actualiza cartas e preços (ou `POST /api/sync` em produção); `npm run sync:fingerprints` — calcula as assinaturas da arte em falta. Depois da versão `v2` (battlefields rodados antes do resize) este sync tem de voltar a correr em produção.
5. `npm test` — usa o executor de testes do Node.js com `tsx` para verificar os cálculos, o agrupamento de cópias, a pesquisa e os filtros da Coleção (incluindo o X da pesquisa e os chips de edição e tipo), a ordem por preço ou por número de coleção, o desempenho por cópia, o desempenho por carta no cartão da Coleção, a etiqueta de set e número nas sugestões da pesquisa, o histórico, o marcador Play (incluindo Conquer aos 7, fim após o tempo, empate combinado, empates do Best of 3, o campo de minutos, o tempo vazio ou 0 sem relógio, o registo V-D-E, o win rate sem empates, os battlefields por jogo, primeiro/segundo, o filtro de legend, os tipos de ponto, o salto do picker com um só jogo, o cartão do ecrã principal e o suporte de ecrã inteiro) e o scan com exemplos conhecidos, incluindo a orientação dos battlefields e a troca de lados da moldura para a carta landscape caber inteira, sem tocar em contas ou cartas reais.

### Vercel (hosting)

A Vercel compila o projeto (`npm run build`) e serve cada push/PR. **Não** agendamos sync na Vercel (o cron nativo não envia o segredo `x-sync-secret`). O **scan** em produção usa a câmara do telemóvel e OCR **no browser** (Tesseract) — sem API extra na Vercel; só `OPENAI_API_KEY` se quiseres fallback por visão. O pedido **Analisar** (`POST /api/scan/session`) tem de caber no limite de **4,5 MB** do corpo de uma função Vercel; o Scan comprime o lote antes de enviar. Sem sessão, as rotas `/api/…` respondem JSON 401 em vez de redireccionar para a página de login em HTML. As funções do servidor correm em **Dublin** (`vercel.json`), ao lado da base de dados na Irlanda: cada consulta demora ~1 ms em vez de ~80 ms (ida e volta a Washington). Configuração detalhada: **`docs/DEPLOY_VERCEL.md`**.

### GitHub Actions (grátis)

- **CI:** nos pedidos de integração para `main` e alterações nessa branch, corre lint, typecheck, testes e build (sem secrets reais).
- **Sync diário:** chama a app em produção (`APP_URL` nos secrets) com o header `x-sync-secret` — primeiro `/api/sync` (cartas e preços), depois `/api/sync/fingerprints` em lotes até não faltar nenhuma assinatura. Ver `README.md` e `docs/DEPLOY_VERCEL.md`.

Mais contexto de produto: `docs/project-context.md`.