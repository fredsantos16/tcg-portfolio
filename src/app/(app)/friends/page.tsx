import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { FriendsPanel } from "@/components/friends-panel";
import { MissingProfileMessage } from "@/components/missing-profile-message";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db";
import { friendships, profiles } from "@/db/schema";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Amigos · Riftbound | SealedUp",
};

export default async function FriendsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    return <MissingProfileMessage />;
  }

  const db = getDb();
  const friends = await db
    .select({
      id: friendships.id,
      friendId: friendships.friendId,
      displayName: profiles.displayName,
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