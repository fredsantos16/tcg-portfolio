import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { friendships, profiles } from "@/db/schema";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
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

  const db = getDb();
  const rows = await db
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

  return NextResponse.json({ friends: rows, myFriendCode: profile.friendCode });
}

const postSchema = z.object({
  friendCode: z.string().min(4).max(16),
});

export async function POST(request: Request) {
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

  const parsed = postSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const code = parsed.data.friendCode.trim().toUpperCase();
  const db = getDb();
  const [friend] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.friendCode, code))
    .limit(1);

  if (!friend) {
    return NextResponse.json({ error: API_ERROR_PT.friendCodeNotFound }, { status: 404 });
  }
  if (friend.id === profile.id) {
    return NextResponse.json({ error: API_ERROR_PT.cannotAddSelf }, { status: 400 });
  }

  const existing = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.userId, profile.id),
        eq(friendships.friendId, friend.id),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json({ ok: true, alreadyFriends: true });
  }

  await db.insert(friendships).values({
    userId: profile.id,
    friendId: friend.id,
    status: "accepted",
  });

  await db
    .insert(friendships)
    .values({
      userId: friend.id,
      friendId: profile.id,
      status: "accepted",
    })
    .onConflictDoNothing({
      target: [friendships.userId, friendships.friendId],
    });

  return NextResponse.json({ ok: true, friendId: friend.id });
}