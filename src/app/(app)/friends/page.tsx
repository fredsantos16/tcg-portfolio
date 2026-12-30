import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { FriendsPanel } from "@/components/friends-panel";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageHeader } from "@/components/page-header";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { getDb } from "@/db";
import { friendships, profiles } from "@/db/schema";
import { runDbSafe } from "@/lib/db-errors";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Amigos · Riftbound | SealedUp",
};

export default async function FriendsPage() {
  try {
    return await withDeadline(renderFriendsPage(), PAGE_DATA_DEADLINE_MS, "friends");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderFriendsPage() {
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

  const friendsResult = await runDbSafe("friends.list", async () => {
    const db = getDb();
    return db
      .select({
        id: friendships.id,
        friendId: friendships.friendId,
        displayName: profiles.displayName,
        nickname: friendships.nickname,
        friendCode: profiles.friendCode,
      })
      .from(friendships)
      .innerJoin(profiles, eq(profiles.id, friendships.friendId))
      .where(
        and(
          eq(friendships.userId, profile.id),
          eq(friendships.status, "accepted"),
        ),
      );
  });
  if (!friendsResult.ok) {
    return <DatabaseUnavailableMessage hint={friendsResult.failure.userHint} />;
  }
  const friends = friendsResult.value;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Amigos"
        subtitle="Quando adicionas um amigo, ambos podem ver as cartas e o valor da coleção um do outro. Só tu podes editar a tua coleção."
      />
      <FriendsPanel initialFriends={friends} myFriendCode={profile.friendCode} />
    </div>
  );
}