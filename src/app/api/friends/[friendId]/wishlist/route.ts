import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { loadFriendWishlistView } from "@/lib/wishlist/store";

type Params = { params: Promise<{ friendId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { friendId } = await params;
  if (!isUuid(friendId)) {
    return NextResponse.json({ error: API_ERROR_PT.friendNotFound }, { status: 404 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: API_ERROR_PT.unauthorized }, { status: 401 });
  }

  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return profileGate.response;
  }

  const result = await runDbSafe("wishlist.friend", () =>
    loadFriendWishlistView(profileGate.profile.id, friendId),
  );
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }
  if (!result.value) {
    return NextResponse.json({ error: API_ERROR_PT.notFriends }, { status: 404 });
  }
  return NextResponse.json(result.value.view);
}
