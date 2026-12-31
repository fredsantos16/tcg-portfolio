import { notFound } from "next/navigation";
import { FriendCollectionBrowser } from "@/components/friend-collection-browser";
import { isUuid } from "@/lib/uuid";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { friendVisibleName } from "@/lib/display-name";
import { getFriendCollection } from "@/lib/friends";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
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

  const displayName = friendVisibleName({
    nickname: data.friend.nickname,
    displayName: data.friend.displayName,
    fallback: "amigo",
  });

  return (
    <FriendCollectionBrowser
      friendId={friendId}
      displayName={displayName}
      initialEntries={data.entries}
    />
  );
}
