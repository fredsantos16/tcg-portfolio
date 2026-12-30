# TCG Portfolio — Riftbound (MVP)

PWA privada para o grupo do Frederico: coleção **Riftbound**, valor em **EUR**, amigos (só leitura), marcador de partidas **Play** e sessões de **scan** multi-carta.

## Repositório

| Remoto | URL | Notas |
|--------|-----|--------|
| **GitHub (fonte de verdade)** | https://github.com/fredsantos16/tcg-portfolio | Repositório **privado**; desenvolvimento e deploy a partir daqui. |
| Origin (draft temporário) | https://origin.cursor.com/git/frederico-santos/tmp-a457f8e4de55188b.git | Rascunho Cursor/Origin usado para o MVP inicial; manter só como histórico até arquivar. |

Branch principal: **`main`** (MVP fundacional). Branch de feature histórica: **`cursor/riftbound-mvp-8b88`**.

**Não usar** o repo `sealed-up` — é outro produto (Eleventy / Shopify selados).

## O que já funciona

- **Stack:** Next.js 15 (App Router), TypeScript, Tailwind, ESLint, Drizzle + Postgres, Supabase Auth (magic link, Google OAuth com convite no registo).
- **Catálogo:** script/API de sync com [RiftHunt bulk API](https://api.rifthunt.com/bulk/cards) — impressões, acabamentos reais (`printings.catalog_finishes`, campo `finishes` do bulk) + preços EUR Cardmarket em cache (`price_snapshots`).
- **Convites:** registo só com código (`invites`); login para utilizadores existentes.
- **Coleção:** pesquisa e scan, grelha/lista, quantidades, valor estimado e cartas únicas. Os battlefields landscape (imagens oficiais 1038×744, por exemplo Targon's Peak e Vilemaw's Lair) continuam em molduras ao alto como as outras cartas. A arte troca a largura com a altura da moldura e roda 90° no sentido dos ponteiros do relógio, para a carta inteira ficar visível, sem recorte nem faixa estreita. Battlefields que o catálogo já publica ao alto (744×1039) não rodam. A mesma regra vale na grelha, na lista, no detalhe, na pesquisa, no Scan e na coleção de amigos. Ao escrever um nome, cada sugestão mostra a imagem, o nome e o set com o número de coleção (por exemplo `OGN 196/298`), a partir dos campos já guardados no catálogo. Se a impressão não tiver número, a sugestão fica como antes: imagem, nome e set. Há um filtro de TCG (**Todos** por defeito, com **Riftbound** à mão); o valor estimado segue esse filtro e **não** altera o separador Valor. As cópias da mesma impressão (ex.: 2 normal + 1 foil) aparecem num só cartão, ordenado do preço unitário mais alto para o mais baixo, com a quantidade entre − e +. O preço no cartão é o da versão mais cara que tens (na Repulse com foil, o da foil). Por baixo desse preço aparece o desempenho **por carta**, no formato `+0,42€ (+8%)`: o trend de hoje face ao trend do dia em que cada cópia entrou, a mesma regra do Valor. Várias cópias adicionadas em dias diferentes usam a média desses ganhos; a percentagem é a mesma. Normal e foil contam à parte; ao tirar uma cópia, sai a mais antiga. As cópias que já estavam na coleção quando o desempenho começou **não** mostram um 0 % inventado: a linha fica em branco até haver pelo menos uma cópia com preço de entrada real. Se a carta mistura essas cópias antigas com outras adicionadas depois, a média usa só as posteriores. Tocar na carta abre o detalhe: o mesmo preço unitário e o mesmo desempenho do cartão, cópias por acabamento, total, e um gráfico pequeno com o histórico de `price_snapshots` só dos acabamentos reais do catálogo. Se a carta tiver mais do que um acabamento, − e + perguntam a versão; se só existir uma, alteram essa. A pesquisa já não tem o interruptor Normal/Foil: ao adicionar, pergunta o acabamento quando o catálogo tem os dois. Versões Normal/Foil e edições com o mesmo `oracleId` contam uma vez nas únicas; sem esse identificador, usa-se `printingId`.
- **Valor:** tem o seu próprio selector de TCG, independente da Coleção. Sem filtro mostra a coleção inteira; **Riftbound** mostra só esse jogo. O número grande é o valor de hoje. Por baixo há dois indicadores: a **variação do valor**, entre os dois últimos registos diários, que inclui cartas que entraram ou saíram; e o **desempenho**, que compara o trend de hoje com o trend do dia em que cada cópia entrou. Três cópias adicionadas em dias diferentes usam a média desses três preços. Normal e foil contam à parte. Ao tirar uma cópia, sai a mais antiga. As cópias que já estavam na coleção quando isto entrou ficam com o trend desse momento, e o desempenho delas começa em zero. O gráfico abre em **Valor** e pode passar a **Desempenho**. O filtro de TCG aplica-se aos dois. Distingue coleção vazia, preços indisponíveis e estimativa parcial. O histórico de valor começa no primeiro valor positivo. Com um único TCG na coleção, o filtro desse jogo usa o mesmo histórico diário. Se no futuro houver vários jogos, o filtro de um TCG reconstrói o valor com as cópias que estavam na coleção em cada dia.
- **Amigos:** copiar ou partilhar o código e consultar mutuamente as coleções em modo de leitura. Deixou de estar na barra de separadores: abre-se no menu do avatar da conta.
- **Ajuda:** página `/ajuda`, com sessão iniciada, no menu da conta por baixo de **Amigos** e acima de **Sair**. Explica Coleção, Valor, Play, Scan e como adicionar o site ao ecrã principal (iPhone, Android e computador).
- **Play:** o separador Play substitui Amigos na barra do telemóvel e no menu do computador. O ecrã inicial abre em **Jogar**, com **Nova partida** como acção principal. Na primeira vez que abres o Play num telemóvel (iPhone ou Android) ainda dentro do browser, aparece um cartão curto no topo: a barra do browser fica visível enquanto o site está no browser, e adicionar ao ecrã principal tira essa barra. O cartão liga a `/ajuda#ecra-principal`. **Percebi** guarda a dispensa neste dispositivo (`localStorage`) e o cartão automático não volta a aparecer, mesmo depois de recarregar ou de uma partida nova. O cartão não aparece no computador, nem quando a app já corre a partir do ícone do ecrã principal. No iPhone, o botão de ecrã inteiro da partida abre a mesma explicação curta, com ligação à Ajuda; **Percebi** não impede esse botão. No computador, no Android e no iPad, o mesmo botão pede ecrã inteiro de verdade quando o browser o permite. Se já houver uma partida a meio neste dispositivo, o botão principal passa a **Continuar partida**. Enquanto só o **Riftbound** estiver jogável, Nova partida entra directo na configuração desse jogo; o picker de TCG volta a aparecer quando houver um segundo jogo pronto. A configuração segue quatro passos, com **Voltar** / **Continuar**: formato e tempo, legends, battlefields, e quem começa (opcional). O formato começa em **Best of 3**; **Best of 1** continua disponível. Os passos `1. Formato`, `2. Legends`, `3. Battlefields` e `4. Começar` são só um indicador de progresso, numa linha, sem aspecto de botão. O tempo por ronda começa em 60 minutos: o campo pode ficar vazio enquanto se escreve, e só no **Continuar** se valida. **Vazio** ou **0** desliga o relógio; com relógio, o valor vai de 5 a 180 minutos. 1 a 4 minutos não são aceites. A pesquisa de nomes só mostra a lista depois de tocares no campo ou escreveres, e a lista do catálogo faz scroll até ao fim. Cada jogador escolhe uma legend e um battlefield. Depois da escolha, a pesquisa e a lista escondem-se; para mudar, remove o nome escolhido. Os dois jogadores marcam no mesmo telemóvel, com o aparelho no meio da mesa. O cartão do adversário (Dark Teal) ocupa a metade de cima e está rodado 180°, para ficar virado para ele; o teu cartão (Aquamarine) ocupa a metade de baixo, virado para ti. Se ficou definido quem começa, o teu cartão mostra **1st** ou **2nd** e o do adversário mostra o contrário; se não ficou definido, mantém-se **Tu** e **Adversário**. Cada cartão tem Hold, Conquer, Ability, o total, **Anular** e **Pedir empate**. Cada lado só anula o próprio último ponto, e só se esse ponto ainda for o mais recente do jogo. **Anular** também cancela a pergunta de Conquer aos 7 ou o pedido de empate desse lado. No meio, o relógio está rodado para o interior do telemóvel, para os dois o lerem; ao lado há duas filas de bolas pequenas, uma por jogador, marcadas H, C ou A (Hold, Conquer, Ability). Com tempo 0 o relógio não aparece: ficam as filas de pontos e **Jogo N**, sem contagem, tempo extra nem **Terminar jogo**. O jogo acaba aos 8 pontos ou por empate combinado. As filas ficam alinhadas à direita; a bola mais recente entra à esquerda, para se compararem pelo comprimento. Os nomes dos battlefields não aparecem durante o jogo; escolhem-se na configuração e entre jogos do Best of 3 (um por jogador, e o mesmo battlefield pode voltar num jogo seguinte), e ficam no histórico. Partidas antigas com até 3 battlefields por jogador continuam a abrir. Cada ponto é Hold, Conquer ou Ability. No jogo normal, ganha quem chegar primeiro a 8. Aos 7, Hold e Ability ainda podem marcar o 8.º ponto. Conquer aos 7 pergunta se os dois battlefields foram marcados neste turno: se sim, o ponto conta e pode ganhar; se não, o resultado fica 7 (nas regras isso é comprar uma carta, não um empate do jogo). O relógio desce até 0 e depois mostra **Tempo esgotado** e passa a contar para cima com `+`, a âmbar. Depois do tempo, os pontos continuam a marcar-se da mesma forma, sem contar turnos extra. Aparece **Terminar jogo**: vantagem de 2 ou mais pontos ganha o jogo; vantagem de 1 ou empate no resultado deixa o jogo empatado. Um jogador pode pedir empate a qualquer momento do jogo, mesmo antes do tempo; o outro aceita (o jogo fica empatado) ou recusa (continua). No Best of 3, ganha quem chegar a 2 jogos. Depois de um jogo empatado a partida acaba logo: se um jogador tiver mais vitórias, ganha a partida (1–0 e empate no 2.º jogo → vitória, sem 3.º jogo); se as vitórias estiverem iguais, a partida é empate e grava-se como empate (1–1 e empate no 3.º, ou empate logo no 1.º jogo com 0–0). O menu da partida (ícone no topo) mostra **Sair**: **Pausar** deixa a partida neste dispositivo para **Continuar partida**; **Abandonar** pede confirmação e descarta o progresso, sem gravar no histórico. O ecrã inteiro fica no topo. O ecrã de fim/guardar fica direito. As partidas recentes ficam em **Jogar**. Cada cartão fechado mostra uma pastilha **Vitória**, **Derrota** ou **Empate**, as legends, o resultado em jogos e a data. Tocar abre o detalhe; cada jogo usa a mesma pastilha. O toque volta a fechar. **Jogar** e **Estatísticas** estão no mesmo trilho: o separador activo fica a menta e o inactivo continua a parecer botão, com texto teal. Em **Estatísticas** o selector é um único botão com o valor actual (**Todas**, ou o nome da legend). Tocar abre a lista, com **Todas** primeiro e depois as legends já jogadas; escolher fecha a lista e o ecrã inteiro recalcula. O selector começa em **Todas**. O registo é ao nível da partida, no formato `V-D-E` (por exemplo `1-2-1`), com a legenda **V-D-E** ao lado. O win rate é vitórias a dividir por vitórias + derrotas; os empates ficam de fora e, sem partidas decididas, aparece `—`. O mesmo registo e win rate valem nos cruzamentos. **Todas** mostra a legend mais jogada, a mais enfrentada, o melhor e o pior matchup (só com pelo menos 3 partidas decididas), os rankings de battlefield e o win rate a começar primeiro ou em segundo. Com uma legend escolhida, a legend mais jogada esconde-se; a mais enfrentada mantém-se. Battlefields e primeiro/segundo usam cada jogo: o battlefield desse jogo, quem começou nesse jogo e o vencedor desse jogo. Os teus battlefields têm dois rankings (quando começaste primeiro e quando começaste em segundo); os do adversário ordenam-se pelo win rate do jogo, independentemente de quem começou. Jogos sem quem começou definido ficam de fora desses cortes, com uma nota a dizer quantos foram. Os rankings mostram sempre o `V-D-E` ao lado da percentagem; a lista completa inclui linhas com menos de 3 jogos. Nos pontos, destaca-se o tipo que mais marcas (Hold, Conquer ou Ability), com contagens e percentagens; os totais do adversário ficam numa linha secundária. As partidas guardam-se na conta com sessão iniciada. **É preciso aplicar as migrações** `0005_play_matches` e `0006_play_untimed_matches` (`npm run db:migrate`) antes de o histórico gravar em produção. A `0006` deixa gravar partidas sem relógio (`time_limit_seconds` = 0).
- **Scan:** modo **Mesa** (uma foto → até 6 cartas), câmara ao vivo carta a carta (1–14 por lote), ou ficheiros (2–14); **confirmar lote** com linhas compactas, faixa-resumo teal, revisão rápida, **Tudo certo — adicionar N cartas** no fim (inclui lotes parciais), sem botão por carta nas reconhecidas com confiança, **Ignorar** / resolver dúvidas, Normal/Foil só quando o catálogo tem **normal e foil** (ex. Repulse); cartas só-foil ficam em foil sem toggle. Antes de **Analisar**, cada carta é reencodada em JPEG mais leve (até 744 px) para o pedido caber no limite de 4,5 MB da Vercel — um lote de 13 fotos da câmara ao vivo já não deve falhar com «Resposta inesperada do servidor.»
  - **Fase 1 — precisão (concluída):** OCR gratuito no browser (Tesseract) só na faixa do nome e no número de coleção («OGN · 124/298»); no servidor, **número primeiro** (impressão exacta) e depois **nome aproximado com confiança**; estados honestos por carta (pelo número / pelo nome com % / a confirmar / não reconhecida / célula vazia).
  - **Fase 2 — deteção automática (concluída, a testar no iPhone):** a Mesa usa a **câmara nativa** (foto em resolução máxima) e o **OpenCV.js** encontra os 4 cantos de cada carta em qualquer posição, endireita-a e só depois lê — a grelha deixou de ser obrigatória. A câmara ao vivo com grelha continua como alternativa e também endireita a carta dentro de cada contorno. Cartas viradas ao contrário são lidas na mesma; quando uma carta existe no set original e numa promo, sugere o set original. *Correção:* na primeira versão a página congelava ("A abrir câmara…") quando o OpenCV acabava de carregar — resolvido e coberto por um teste.
  - **Fase 2b — deteção reescrita a partir do teste no iPhone (concluída):** com as 6 fotos reais do Frederico (mesa de mosaico escura, luz branca e quente, carta virada, pano branco, carta de perto com e sem capa) a deteção antiga achava 12 de 26 cartas e 7 caixas falsas (juntas do mosaico). Agora: **26 de 26 cartas encontradas (uma só pela metade), 0 caixas falsas**. Procura arestas em 3 versões da foto (cinzento, saturação de cor e iluminação compensada), confirma cada candidata pelo conteúdo (tem detalhe por dentro, arestas nos 4 lados, contraste com a mesa), escolhe por pontuação, corta «espigões» de rugas e sombras e afina cada lado na foto em maior resolução. As cartas são **guardadas ao alto** (`exportRectifiedCardPixels` e, a seguir, leitura do texto das regras a 0° e a 180°). A caixa de texto visual pode falhar numa foil invertida, quando o brilho da arte em baixo parece uma caixa branca; o texto das regras só roda a carta se um dos lados se ler claramente melhor. A Mesa mostra **dicas para a foto**. As 6 fotos e os cantos marcados à mão estão em `tests/fixtures/scan-photos/` e correm em `npm test`.
  - **Fase 3 — reconhecimento pela imagem (concluída, custo zero):** cada carta endireitada é comparada com as imagens oficiais das ~1 760 impressões do catálogo por uma **assinatura visual da arte** (formas + cores, 115 caracteres por impressão, ~0,2 MB no total, ~0,4 MB contando o URL de origem). As assinaturas do catálogo são calculadas pelo sync e guardadas na coluna `printings.art_fingerprint`. Os battlefields landscape são rodados 90° antes desse cálculo, para a foto ao alto coincidir com o catálogo. A versão da assinatura passou a `v2`: **em produção é preciso correr `npm run sync:fingerprints`** (ou esperar pelo sync diário) antes de o scan por imagem dos battlefields ser de confiança. Junta-se ao OCR: o número de coleção continua a mandar quando é lido; a arte decide a carta quando o texto falha (campeões, full-art, foils) e escolhe a impressão certa (alternate art, Showcase) quando só o nome foi lido. Confiança alta → **«Reconhecida pela imagem»** e fica escolhida; dúvida ou leituras em desacordo → **«Qual destas é?»** com as 3 mais prováveis e a imagem do catálogo. Nas 6 fotos reais, contra o catálogo inteiro: **24 de 25 cartas inteiras escolhidas sozinhas e certas, a 25.ª é a 1.ª sugestão, 0 escolhas erradas**.
  - **Sync do catálogo corrigido:** o sync diário falhava com os dados atuais da RiftHunt (cartas sem ficha Cardmarket vêm com `null`; as versões «(Metal)» repetem o id de coleção da carta normal). Ambos resolvidos, com migração.
  - **Sync das assinaturas a funcionar na Vercel:** o 1.º sync diário (26/12) carregou o catálogo (1 758 cartas, 3 056 preços), mas o passo das assinaturas excedia os 60 s da Vercel. Causa: as funções corriam em Washington e a base de dados está na Irlanda, e cada carta era gravada à parte (150 idas e voltas pelo Atlântico por lote); além disso o limite de tempo não cancelava os downloads em curso. Agora: funções em **Dublin** (`vercel.json`, ao lado do Supabase — todas as páginas ficam mais rápidas), **uma só escrita por lote** (com 80 ms de latência: 19,4 s → 2,3 s por 150 cartas), **prazo rígido** de 40 s que cancela o que está em curso, e o workflow **repete** um lote falhado em vez de parar.
- **Docs PT:** `docs/TECNOLOGIAS.md`, `docs/project-context.md`, `docs/DEPLOY_VERCEL.md` (deploy HTTPS).
- **Marca SealedUp:** esquema UI **creme** (workspace) + faixas teal, Tondu/Sofia/Manrope; **`docs/branding/TOKENS.md`** e `src/app/globals.css`.
- **Navegação:** no computador e no telemóvel as quatro áreas (Coleção, Valor, Play, Scan) são links reais. Amigos e Ajuda estão no menu da conta. O separador activo segue só o URL. A página nova substitui a anterior quando o servidor acaba; se a base de dados ou a sessão não responderem a tempo, aparece um aviso para tentar de novo. No Scan, a pré-visualização da câmara fica acima da barra e a câmara fecha ao sair.

## Próximas verificações da interface

- Confirmar a partilha nativa e a barra inferior num iPhone físico (Coleção → Valor, Play, Scan, e regresso de Scan com a câmara ao vivo). Confirmar também Amigos e Ajuda no menu do avatar.
- No Play, num iPhone ou Android ainda no browser, confirmar o cartão do ecrã principal na primeira visita, **Percebi**, e que o cartão não volta após recarregar. Confirmar que não aparece no computador nem com a app aberta pelo ícone. No iPhone, o botão de ecrã inteiro da partida deve abrir a explicação com ligação a `/ajuda#ecra-principal`.
- No Play, depois de `npm run db:migrate` (`0005_play_matches` e `0006_play_untimed_matches`): no computador e no telemóvel, confirmar que **Jogar** abre com **Nova partida** (ou **Continuar partida** se houver uma a meio), que cada partida recente mostra a pastilha **Vitória** / **Derrota** / **Empate**, legends, resultado em jogos e data, que tocar abre o detalhe com a mesma pastilha em cada jogo, que **Jogar** e **Estatísticas** estão no mesmo trilho e o separador inactivo continua a parecer botão, que **Estatísticas** abre em **Todas** num único botão (sem fila de pastilhas), que tocar abre a lista com **Todas** primeiro, que escolher uma legend fecha a lista e recalcula o ecrã, que Escape ou um toque fora fecha a lista, que o registo aparece como `V-D-E` com win rate sem empates, e que a barra inferior não tapa o último conteúdo. Confirmar também uma Bo3 2–1: cada jogo conta para o battlefield desse jogo. Se algum jogo ficou sem quem começou, a nota deve dizer quantos ficaram de fora de primeiro/segundo. Na configuração, o formato começa em **Best of 3**; os quatro passos ficam numa só linha e não parecem botões. Apagar o 60 do tempo deixa o campo vazio; voltar a escrever 60 fica `60`. **Vazio** ou **0** avança sem relógio; 1 a 4 minutos mostram o erro no **Continuar**. Escolher uma legend esconde a pesquisa; a lista de battlefields faz scroll para além da letra B; escolher um battlefield esconde a pesquisa; no passo 4, **Não definir** / **Tu** / **Adversário** parecem botões antes de escolher. Durante a partida, os dois cartões quase dividem o ecrã, o do adversário está virado para o outro lado da mesa, o relógio do meio está virado para o interior, as duas filas de bolas H/C/A ficam à direita e crescem para a esquerda, os battlefields não aparecem, **1st** / **2nd** ficam em cada cartão e só quando quem começa foi definido, e **Anular** em cada cartão só desfaz o último ponto desse lado. Numa partida sem relógio (campo vazio ou 0), o relógio não aparece, o jogo não termina por tempo, e a partida fica no histórico depois de guardar. Aos 7, Conquer pergunta pelos dois battlefields; Hold e Ability marcam o 8. Deixar o relógio passar de zero, continuar a marcar, **Terminar jogo** com vantagem de 2 (ganha) e com vantagem de 1 (empate). Pedir empate, recusar e aceitar. No Best of 3, confirmar vitória após 1–0 e empate, empate da partida após 1–1 e empate no 3.º, e empate logo no 1.º jogo. Completar o passo entre jogos com um battlefield por jogador, abrir o menu do topo, **Sair** → **Pausar** e **Continuar partida**, e **Sair** → **Abandonar** com confirmação. Abrir uma partida recente para ver battlefields e pontos. A barra de baixo da partida já não existe.
- Na Coleção, filtrar **Riftbound**, confirmar que o valor estimado muda e que o separador Valor mantém o seu próprio filtro. Agrupar 2 normal + 1 foil, usar −/+, abrir o detalhe e o gráfico de preço. Confirmar que o cartão mostra o preço unitário da versão mais cara (Sabotage: 4,14 €, não 8,28 €) e, por baixo, o desempenho por carta (`+0,42€ (+8%)`) quando essa carta já tem uma cópia adicionada depois do início do desempenho. Uma carta que só tem cópias antigas fica sem essa linha. O detalhe deve repetir o mesmo preço unitário e o mesmo desempenho. Uma carta só-foil não desenha linha Normal no gráfico.
- No Valor, depois de `npm run db:migrate` (`0004_collection_holding_events`), confirmar o total, a variação do valor, o desempenho e o interruptor **Valor | Desempenho**, no computador e no telemóvel. Adicionar uma cópia e confirmar que o desempenho dessa cópia começa perto de zero.
- Comparar os totais de uma coleção real antes e depois da sincronização diária, incluindo cartas sem preço.
- **Scan Fase 3 no iPhone:** depois de aplicar a migração e calcular as assinaturas (ver [Ativar o reconhecimento por imagem](#ativar-o-reconhecimento-por-imagem)), repetir as fotos da mesa e confirmar «Reconhecida pela imagem» e a lista «Qual destas é?».
- **Battlefields:** na Coleção (grelha e lista), pesquisa, detalhe, Scan e amigos, confirmar que Vilemaw's Lair, Targon's Peak e The Candlelit Sanctum aparecem inteiros na moldura ao alto (arte rodada 90°, sem faixa recortada). Um battlefield SFD ao alto não deve rodar. No Scan, fotografar um battlefield **ao alto**, como as outras cartas, e confirmar que a sugestão é o battlefield e não uma unidade.
- **Scan, lote grande na câmara ao vivo:** com sessão iniciada, capturar 13 cartas, carregar em **Analisar** e confirmar que aparece o passo de confirmar o lote (sem «Resposta inesperada do servidor.»). Repetir com 14 cartas. Se a sessão tiver expirado, a mensagem deve pedir para entrar outra vez.
- **Limitações conhecidas:** numa mesa escura os cantos ficam em média a ~6 % do lado curto da carta (no pano branco ~2 %) — a comparação da arte tolera isto experimentando a janela ligeiramente deslocada; numa das fotos de teste a Stalwart Goatherd só é encontrada pela metade de baixo e aí a imagem não a reconhece (fica «Qual destas é?»). Versões com a mesma arte (p.ex. «(Metal)» e a normal, ou reimpressões numa promo) não se distinguem pela imagem: fica a preferida do catálogo e o aviso «Há N outras impressões».

## Próximos passos

- **Confirmar o próximo sync diário** (Actions → Sync catalog (daily)): os dois passos a verde.
- **Play:** fazer `git pull` até `main` incluir o merge do Play, depois `npm run db:migrate` (`0005_play_matches` e `0006_play_untimed_matches`) **na base de produção**. Sem a `0005` o separador Play não consegue ler o histórico. Sem a `0006` uma partida com tempo vazio ou 0 não grava. Confirmar que uma partida terminada, com e sem relógio, aparece no histórico depois de recarregar.
- **Coleção:** no computador e no telemóvel, escrever um nome na pesquisa e confirmar que cada sugestão mostra o set e o número (por exemplo `OGN 196/298`) ao lado da imagem; adicionar a carta a partir dessa sugestão. Confirmar também o desempenho por carta debaixo do preço unitário, a linha em branco nas cartas só com cópias antigas, o filtro **Riftbound**, e que o detalhe repete o mesmo preço e o mesmo desempenho.
- **Scan:** no iPhone, com sessão iniciada, capturar 13 cartas na **Câmara ao vivo**, carregar em **Analisar** e confirmar o ecrã de confirmar lote. Depois, no iPhone, repetir a foto da Sabotage e confirmar que a **Foto** fica ao alto. O Sett já ficou ao alto no reteste das 00:24; a sugestão a 77% continua a pedir confirmação, o que é o comportamento previsto quando a arte não chega para aceitar sozinha. Depois: corrigir uma caixa à mão na pré-visualização da Mesa; usar a imagem reconhecida para alinhar o recorte (cartas encontradas só pela metade); OCR mais robusto para cartas com capa.

## Configuração inicial

1. Criar projeto **Supabase** (EU se possível).
2. Copiar `.env.example` → `.env.local` e preencher URL, anon key e `DATABASE_URL`. Em **Project URL** use só a raiz do projeto (ex. `https://xyz.supabase.co`); **não** incluas `/rest/v1` nem outros caminhos — a app valida isto ao criar o cliente Supabase e falha com erro explícito se a URL tiver path.
3. Aplicar migrações: `npm run db:migrate` (ou `db:push` em dev).
4. Criar convites: `npx tsx scripts/seed-invite.ts [CODE] [maxUses] [note]`.
5. Sync inicial: `npm run sync:catalog` (ou `POST /api/sync` com header `x-sync-secret`) e depois `npm run sync:fingerprints` (assinaturas da arte para o scan, ~20 s).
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

# 5. Import inicial do catálogo RiftHunt + assinaturas da arte (scan por imagem)
npm run sync:catalog
npm run sync:fingerprints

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
5. **Região das funções: Dublin (`dub1`)**, definida em [`vercel.json`](vercel.json), ao lado da base de dados Supabase (`eu-west-1`, Irlanda). Se a base de dados mudar de região, muda também esta.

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

Depois do catálogo, o mesmo workflow chama **`POST /api/sync/fingerprints`** em lotes (cada chamada calcula até 150 assinaturas com um prazo rígido de 40 s, grava-as numa só escrita e devolve `{ updated, failed, skipped, remaining }`; `skipped` = interrompidas pelo prazo, ficam para o lote seguinte) até não faltar nenhuma. Um lote que falhe é repetido (até 3 falhas seguidas), sem perder o que já ficou gravado. Só são calculadas as impressões novas, as que mudaram de imagem ou as que falharam há mais de 24 h — num dia normal é 0–10 imagens.

Alternativa local/script: `npm run sync:catalog` e `npm run sync:fingerprints` (usam `DATABASE_URL` diretamente, sem HTTP).

### Ativar o reconhecimento por imagem

Uma vez, em produção, **antes ou logo depois do merge** (com o `DATABASE_URL` de produção no `.env.local`):

1. `npm run db:migrate` — aplica migrações Drizzle (incl. `0003_printings_catalog_finishes` para acabamentos no scan, `0004_collection_holding_events` para o preço de entrada de cada cópia, `0005_play_matches` para o histórico do Play e `0006_play_untimed_matches` para gravar partidas sem relógio). Se a base foi criada com `db:push` em vez de migrações e o `migrate` falhar logo na `0000`, usa `npm run db:push`.
2. `npm run sync:fingerprints` — calcula as ~1 760 assinaturas a partir das imagens oficiais (~20 s). Depois desta alteração dos battlefields a versão é `v2`: as assinaturas `v1` deixam de ser lidas e o sync recalcula-as. Sem este passo, o reconhecimento por imagem dos battlefields não é de confiança.

Até lá o scan continua a funcionar só com OCR (a app deteta que a coluna ainda não existe ou está vazia).

## CI (GitHub Actions)

Em cada push/PR para `main`, [`.github/workflows/ci.yml`](.github/workflows/ci.yml) executa `npm ci`, `lint`, `typecheck`, `test` e `build` com variáveis placeholder (sem secrets reais).

## Scripts

| Comando | Uso |
|--------|-----|
| `npm run dev` | Desenvolvimento |
| `npm run lint` / `typecheck` | Qualidade |
| `npm test` | Totais, cartas únicas, agrupamento Normal/Foil, desempenho por cópia e por carta no cartão da Coleção, etiqueta de set e número na pesquisa, histórico, marcador Play (pontos, undo, Best of 3, relógio, tempo vazio ou 0 sem relógio, campo de minutos, Conquer aos 7, fim após o tempo, empate combinado, empates do Best of 3, estatísticas de registo V-D-E, win rate sem empates, battlefields por jogo, primeiro/segundo, filtro de legend e tipos de ponto, salto do picker enquanto só houver um jogo, cartão do ecrã principal e suporte de ecrã inteiro) e scan (geometria, deteção de cartas com OpenCV, leitura OCR, limiares de matching, orientação dos battlefields, reconhecimento pela imagem com fotos reais contra o catálogo inteiro, compressão do lote para o limite de 4,5 MB da Vercel), sem precisar de base de dados |
| `npm run sync:catalog` | Import RiftHunt → DB |
| `npm run sync:fingerprints` | Calcula as assinaturas da arte em falta (scan por imagem) |
| `npm run db:migrate` | Migrações Drizzle |

## Atribuição

Dados de cartas e preços via **RiftHunt** (ver rodapé da app).