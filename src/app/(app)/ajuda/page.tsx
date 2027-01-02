import type { Metadata } from "next";
import Link from "next/link";
import { HelpHashScroll } from "@/components/help-hash-scroll";
import { PageHeader } from "@/components/page-header";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import {
  PAGE_DATA_DEADLINE_MS,
  isPageDeadlineError,
  withDeadline,
} from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Ajuda · Riftbound | SealedUp",
};

const SECTIONS = [
  { href: "#o-que-e", label: "O que é esta app" },
  { href: "#colecao", label: "Coleção" },
  { href: "#copia", label: "Cópia de segurança" },
  { href: "#valor", label: "Valor" },
  { href: "#play", label: "Play" },
  { href: "#scan", label: "Scan" },
  { href: "#ecra-principal", label: "Adicionar ao ecrã principal" },
] as const;

export default async function HelpPage() {
  try {
    return await withDeadline(renderHelpPage(), PAGE_DATA_DEADLINE_MS, "ajuda");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderHelpPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profileGate = await requireProfileForPage(user.id);
  if (!profileGate.ok) {
    return profileGate.element;
  }

  return (
    <div className="min-w-0 space-y-6">
      <HelpHashScroll />
      <PageHeader
        title="Ajuda"
        subtitle="Como usar a coleção, a cópia de segurança, o valor, o Play, o scan e o ecrã principal do telemóvel."
      />

      <nav aria-label="Secções da ajuda" className="flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <a
            key={section.href}
            href={section.href}
            className="nav-pill min-h-11 px-4"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <section id="o-que-e" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">O que é esta app</h2>
        <p className="text-sm text-muted">
          Esta app guarda a tua coleção Riftbound, mostra quanto vale em euros,
          deixa verificar uma decklist, guardar uma Wishlist, marcar
          partidas no Play e fotografar cartas para as adicionar.
          No menu da conta encontras Alterar nome, Wishlist, Amigos, Cópia de segurança, esta Ajuda e Sair.
          O nome é o que os amigos vêem. Em Amigos podes dar uma alcunha só
          tua a cada amigo: só tu a vês. Amigos serve para partilhar o código
          e ver a coleção e a Wishlist uns dos outros, só em leitura.
        </p>
      </section>

      <section id="colecao" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">Coleção</h2>
        <p className="text-sm text-muted">
          Na Coleção a caixa de texto pesquisa as cartas que já tens, pelo nome
          ou pelo set. Adicionar carta abre a pesquisa do catálogo: cada
          sugestão mostra a imagem, o nome e o set com o número, por exemplo{" "}
          <span className="whitespace-nowrap">OGN 196/298</span>. Essa pesquisa
          não corrige a palavra sozinha quando tocas numa sugestão. A quantidade
          começa em 1; se a deixares assim, um toque adiciona uma cópia. Também
          podes adicionar pelo Scan. Podes filtrar por TCG (Todos ou só
          Riftbound), por edição e por tipo. Sem edição escolhida, as cartas
          ficam do preço unitário mais alto para o mais baixo. Com uma edição,
          ficam pelo número de coleção. O valor estimado desta página segue o
          filtro de TCG e não muda o separador Valor.
        </p>
        <p className="text-sm text-muted">
          <Link href="/deck" className="link-brand">
            Verificar decklist
          </Link>{" "}
          abre uma página à parte, sem novo separador na barra. Colas a lista
          Riftbound e a app diz que cartas te faltam e quanto custaria comprar
          o que falta, pelo trend mais baixo de cada carta. A Rune Pool não
          entra na conta. Qualquer impressão e acabamento que já tenhas conta.
          Depois de verificar, a lista aparece em linhas compactas e o total
          fica visível ao descer a página. Alterar lista volta a abrir a caixa
          de texto. A verificação não fica gravada. Guardar em falta junta
          as cartas reconhecidas à Wishlist.
        </p>
        <p className="text-sm text-muted">
          <Link href="/wishlist" className="link-brand">
            Wishlist
          </Link>{" "}
          abre uma página à parte, também sem novo separador na barra. Há uma
          só lista. Podes pesquisar uma carta no catálogo, escolher a quantidade
          e adicioná-la. Essa pesquisa também não corrige a palavra sozinha
          quando tocas numa sugestão. Guardar em falta e adicionar outra vez somam as
          quantidades. Vês o que falta comprar, o trend mais baixo e o total.
          Podes tirar uma carta ou limpar a lista. Os amigos podem abrir a tua
          Wishlist, só em leitura, a partir da tua coleção partilhada.
        </p>
        <p className="text-sm text-muted">
          As cópias da mesma impressão juntam-se num cartão, com a quantidade
          entre − e +. O preço no cartão é o da versão mais cara que tens. Por
          baixo pode aparecer o desempenho por carta, no formato{" "}
          <span className="whitespace-nowrap">+0,42€ (+8%)</span>. Tocar na
          carta abre o detalhe, as cópias por acabamento e um gráfico pequeno
          do histórico de preço. No detalhe, tocar na miniatura abre a arte em
          grande: pinça ou os botões − / + para aproximar, e arrasta para ver
          os cantos. Se a carta tiver Normal e Foil, a app pergunta
          a versão; se só existir uma, usa essa.
        </p>
      </section>

      <section id="copia" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">Cópia de segurança</h2>
        <p className="text-sm text-muted">
          No menu da conta,{" "}
          <Link href="/copia" className="link-brand">
            Cópia de segurança
          </Link>{" "}
          abre essa página. Descarregar cópia grava um ficheiro com a coleção, o
          histórico de cópias do Valor e a Wishlist. O ficheiro não leva o
          email, o código de amigo nem as partidas do Play. Guarda-o fora da
          app.
        </p>
        <p className="text-sm text-muted">
          Para restaurar, escolhes o ficheiro e vês um resumo: o que tens agora
          e o que o ficheiro traz. Cartas que já não existem no catálogo ficam
          de fora e aparecem na lista. Restaurar substitui a coleção e a
          Wishlist actuais. Tens de marcar a confirmação e escrever
          SUBSTITUIR. Sem isso, nada muda.
        </p>
      </section>

      <section id="valor" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">Valor</h2>
        <p className="text-sm text-muted">
          O Valor tem o seu próprio filtro de TCG. Sem filtro vês a coleção
          inteira. O número grande é o valor de hoje. Por baixo há a variação
          do valor, entre os dois últimos dias, e o desempenho: o preço de hoje
          comparado com o preço do dia em que cada cópia entrou. O gráfico abre
          em Valor e pode passar a Desempenho.
        </p>
      </section>

      <section id="play" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">Play</h2>
        <p className="text-sm text-muted">
          O Play é o marcador para jogar frente a frente. Os dois marcam no
          mesmo telemóvel, com o aparelho no meio da mesa. O ecrã inicial abre
          em Jogar, com Nova partida. Se ficou uma partida a meio neste
          dispositivo, o botão principal passa a Continuar partida. As partidas
          recentes ficam em Jogar, com uma pastilha Vitória, Derrota ou Empate.
          Tocar numa partida abre o detalhe. O registo e as análises ficam em
          Estatísticas: o selector é um botão com o valor actual (Todas, ou a
          legend escolhida). Tocar abre a lista, com Todas primeiro; escolher
          uma opção fecha a lista e recalcula o ecrã. O registo aparece como
          V-D-E; o win rate ignora os empates. O bloco Win Rate mostra o
          resultado a começar primeiro e a começar em segundo.
        </p>
        <p className="text-sm text-muted">
          A configuração tem quatro passos: formato e tempo, legends,
          battlefields, e quem começa (isto último é opcional). O formato
          começa em Best of 3; Best of 1 também está disponível. O tempo por
          ronda começa em 60 minutos. Se deixares o campo vazio ou escreveres
          0, a partida fica sem relógio. Com relógio, o tempo vai de 5 a 180
          minutos.
        </p>
        <p className="text-sm text-muted">
          Cada jogador escolhe uma legend e um battlefield. Durante o jogo, o
          cartão do adversário fica virado para ele e o teu fica virado para
          ti. Cada ponto é Hold, Conquer ou Ability. No jogo normal, ganha quem
          chegar primeiro a 8. Aos 7, Conquer pergunta se os dois battlefields
          foram marcados neste turno. Cada lado só anula o próprio último
          ponto, e só se esse ponto ainda for o mais recente. O total de cada
          jogador fica centrado no cartão. Conceder é um texto pequeno por
          baixo do nome da legend: confirma e o adversário ganha esse jogo.
        </p>
        <p className="text-sm text-muted">
          Um jogador pode pedir empate a qualquer momento; o outro aceita ou
          recusa. Com relógio, o tempo desce até 0 e depois conta o tempo
          extra. Aí aparece Terminar jogo: vantagem de 2 ou mais pontos ganha;
          vantagem de 1 ou igualdade deixa o jogo empatado. Sem relógio, o jogo
          acaba aos 8, por empate combinado ou se um jogador conceder.
        </p>
        <p className="text-sm text-muted">
          No Best of 3, ganha quem chegar a 2 jogos. Depois de um jogo
          empatado a partida acaba: se um jogador tiver mais vitórias, ganha a
          partida; se as vitórias estiverem iguais, a partida é empate. No
          menu da partida, Sair permite Pausar (fica neste dispositivo para
          Continuar partida) ou Abandonar (pede confirmação e não grava no
          histórico). Conceder só fecha o jogo actual; Abandonar descarta a
          partida inteira. No computador, o botão de ecrã inteiro pode esconder a
          barra do browser. No iPhone esse botão explica como adicionar a app
          ao ecrã principal.
        </p>
      </section>

      <section id="scan" className="card scroll-mt-24 space-y-3">
        <h2 className="font-display">Scan</h2>
        <p className="text-sm text-muted">
          No Scan podes fotografar a mesa com até 6 cartas, usar a câmara ao
          vivo carta a carta, ou escolher ficheiros. A app tenta reconhecer
          cada carta pelo número, pelo nome ou pela imagem. No fim confirmas o
          lote antes de adicionar à coleção. Podes ignorar uma carta, corrigir
          uma dúvida, e escolher Normal ou Foil quando o catálogo tem as duas.
          Na pesquisa de Corrigir podes escrever o nome sem apóstrofo e sem a
          vírgula da legend, por exemplo `ksante` ou `riven broken blade`.
          Depois de escolheres a carta, a linha mostra o set e o número, como
          `UNL · 143/219`. Se houver outra impressão no mesmo set ou uma promo,
          Ver outras versões mostra essa lista sem escrever o nome outra vez.
          Na câmara ao vivo, Capturar carta fica por baixo da imagem, para se
          ver o contorno inteiro.
        </p>
      </section>

      <section id="ecra-principal" className="card scroll-mt-24 space-y-4">
        <h2 className="font-display">Adicionar ao ecrã principal</h2>
        <p className="text-sm text-muted">
          Enquanto o site estiver aberto no browser, a barra do browser fica
          visível. No telemóvel, adicionar ao ecrã principal e abrir pelo ícone
          novo tira essa barra. Um site não consegue esconder a barra do
          iPhone com o botão de ecrã inteiro.
        </p>

        <div className="space-y-2">
          <h3 className="font-semibold">iPhone</h3>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>
              No Safari, ou no Chrome e no Brave (usam a mesma folha de
              partilha), toca em Partilhar.
            </li>
            <li>Escolhe Adicionar ao ecrã principal.</li>
            <li>
              No iOS 26, deixa ligada a opção Abrir como app (Open as Web
              App).
            </li>
            <li>
              Confirma e abre o site pelo ícone novo, não pelo browser.
            </li>
          </ol>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold">Android (Chrome)</h3>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Abre o menu do Chrome.</li>
            <li>
              Escolhe Instalar app, ou Adicionar ao ecrã principal.
            </li>
            <li>Abre o site pelo ícone novo.</li>
          </ol>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold">Computador</h3>
          <p className="text-sm text-muted">
            Numa partida, o botão de ecrã inteiro pode esconder a barra do
            browser. Instalar o site é opcional e não faz falta para jogar.
          </p>
        </div>

        <p className="text-sm text-muted">
          Na primeira vez que abres o Play num telemóvel ainda no browser,
          aparece um cartão curto. Percebi esconde esse cartão neste
          dispositivo e não volta a mostrá-lo. A Ajuda continua no menu da
          conta.{" "}
          <Link href="/play" className="link-brand">
            Ir para o Play
          </Link>
        </p>
      </section>
    </div>
  );
}
