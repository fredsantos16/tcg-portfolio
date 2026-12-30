import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { parseFriendNickname } from "@/lib/display-name";
import { setFriendNickname } from "@/lib/friends";
import { isUuid } from "@/lib/uuid";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

type Params = { params: Promise<{ friendId: string }> };

const patchSchema = z.object({
  nickname: z.string().nullable(),
});

export async function PATCH(request: Request, { params }: Params) {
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
  const profile = profileGate.profile;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: API_ERROR_PT.invalidJson }, { status: 400 });
  }

  const parsedBody = patchSchema.safeParse(json);
  if (!parsedBody.success) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const parsedNickname = parseFriendNickname(parsedBody.data.nickname);
  if (!parsedNickname.ok) {
    return NextResponse.json({ error: parsedNickname.error }, { status: 400 });
  }

  const updated = await setFriendNickname(
    profile.id,
    friendId,
    parsedNickname.value,
  );
  if (!updated) {
    return NextResponse.json({ error: API_ERROR_PT.notFriends }, { status: 403 });
  }

  return NextResponse.json({
    friendId: updated.friendId,
    nickname: updated.nickname,
  });
}
