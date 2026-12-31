import type { Metadata } from "next";
import { WishlistBoard } from "@/components/wishlist-board";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { runDbSafe } from "@/lib/db-errors";
import {
  PAGE_DATA_DEADLINE_MS,
  isPageDeadlineError,
  withDeadline,
} from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";
import { loadWishlistView } from "@/lib/wishlist/store";

export const metadata: Metadata = {
  title: "Wishlist · Riftbound | SealedUp",
};

export default async function WishlistPage() {
  try {
    return await withDeadline(renderWishlistPage(), PAGE_DATA_DEADLINE_MS, "wishlist");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderWishlistPage() {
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

  const loaded = await runDbSafe("wishlist.page", () =>
    loadWishlistView(profileGate.profile.id),
  );
  if (!loaded.ok) {
    return <DatabaseUnavailableMessage hint={loaded.failure.userHint} />;
  }

  return (
    <WishlistBoard
      title="Wishlist"
      subtitle="Cartas que queres comprar. Pesquisa uma carta ou guarda as que faltam numa decklist. Os amigos podem abrir esta lista, só em leitura."
      initialView={loaded.value}
      readOnly={false}
      backHref="/collection"
      backLabel="Voltar à coleção"
    />
  );
}
