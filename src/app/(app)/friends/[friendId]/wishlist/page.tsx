import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WishlistBoard } from "@/components/wishlist-board";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { runDbSafe } from "@/lib/db-errors";
import { friendVisibleName } from "@/lib/display-name";
import {
  PAGE_DATA_DEADLINE_MS,
  isPageDeadlineError,
  withDeadline,
} from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { loadFriendWishlistView } from "@/lib/wishlist/store";

export const metadata: Metadata = {
  title: "Lista de desejos · Riftbound | SealedUp",
};

type Params = { params: Promise<{ friendId: string }> };

export default async function FriendWishlistPage({ params }: Params) {
  try {
    return await withDeadline(
      renderFriendWishlistPage(params),
      PAGE_DATA_DEADLINE_MS,
      "friend-wishlist",
    );
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderFriendWishlistPage(params: Params["params"]) {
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

  const loaded = await runDbSafe("wishlist.friendPage", () =>
    loadFriendWishlistView(profileGate.profile.id, friendId),
  );
  if (!loaded.ok) {
    return <DatabaseUnavailableMessage hint={loaded.failure.userHint} />;
  }
  if (!loaded.value) {
    notFound();
  }

  const displayName = friendVisibleName({
    nickname: loaded.value.nickname,
    displayName: loaded.value.displayName,
    fallback: "amigo",
  });

  return (
    <WishlistBoard
      title={`Lista de desejos de ${displayName}`}
      subtitle="Só leitura — vês as cartas que este amigo guardou para comprar."
      initialView={loaded.value.view}
      readOnly
      backHref={`/friends/${friendId}`}
      backLabel="Voltar à coleção do amigo"
    />
  );
}
