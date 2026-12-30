import Link from "next/link";
import { CardArtImage } from "@/components/card-art-image";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/uuid";
import { PageHeader } from "@/components/page-header";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { getFriendCollection } from "@/lib/friends";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
import { formatEurPt } from "@/lib/format";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

type Params = { params: Promise<{ friendId: string }> };

export default async function FriendCollectionPage({ params }: Params) {
  try {
    return await withDeadline(
      renderFriendCollectionPage(params),
      PAGE_DATA_DEADLINE_MS,
      "friend-collection",
    );
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderFriendCollectionPage(params: Params["params"]) {
  const { friendId } = await params;
  if (!isUuid(friendId)) {
    notFound();
  }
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
  const profile = profileGate.profile;

  const data = await getFriendCollection(profile.id, friendId);
  if (!data) {
    notFound();
  }

  const displayName = data.friend.displayName ?? "amigo";
  const { cardCount, pricedCount, totalEurTrend } = data.totals;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title={`Coleção de ${displayName}`}
        subtitle="Só leitura — vês o que este amigo partilhou contigo."
      />
      <section className="summary-teal-band">
        <p className="summary-label font-display">Valor estimado</p>
        <p className="font-hero mt-1">
          {!cardCount
            ? "Coleção vazia"
            : pricedCount
              ? formatEurPt(totalEurTrend)
              : "Preços indisponíveis"}
        </p>
        {pricedCount > 0 && pricedCount < cardCount && (
          <p className="summary-label mt-1">
            {pricedCount} de {cardCount} com preço
          </p>
        )}
      </section>
      <p>
        <Link href="/friends" className="link-brand text-sm">
          ← Voltar aos amigos
        </Link>
      </p>
      {data.entries.length === 0 ? (
        <div className="empty-state-brand px-5 py-8 text-center">
          <p className="font-display text-brand-teal">Ainda sem cartas</p>
          <p className="mt-2 text-sm text-muted">
            Este amigo ainda não adicionou cartas à coleção partilhada.
          </p>
        </div>
      ) : (
        <ul className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.entries.map((row) => (
            <li
              key={`${row.printingId}-${row.finish}`}
              className="card flex min-w-0 gap-3 p-3"
            >
              {row.imgUrl ? (
                <CardArtImage
                  src={row.imgUrl}
                  alt=""
                  cardType={row.cardType}
                  width={48}
                  height={68}
                  className="h-[68px] w-12 shrink-0 rounded-md shadow-sm"
                />
              ) : (
                <div className="h-[68px] w-12 shrink-0 rounded-md bg-surface-elevated" />
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-semibold leading-snug">{row.name}</p>
                <p className="text-xs text-muted">
                  {row.setCode} · {row.finish} × {row.quantity}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
