import { NextResponse } from "next/server";
import { z } from "zod";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";
import {
  WISHLIST_NAME_MAX_CHARS,
  WISHLIST_QUANTITY_MAX,
  WISHLIST_SAVE_MAX_CARDS,
} from "@/lib/wishlist/match";
import {
  clearWishlist,
  loadWishlistView,
  saveMissingCardsToWishlist,
} from "@/lib/wishlist/store";

const saveSchema = z.object({
  cards: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(WISHLIST_NAME_MAX_CHARS),
        quantity: z.number().int().min(1).max(WISHLIST_QUANTITY_MAX),
      }),
    )
    .min(1)
    .max(WISHLIST_SAVE_MAX_CARDS),
});

async function requireWishlistProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: API_ERROR_PT.unauthorized }, { status: 401 }),
    };
  }
  const profileGate = await requireProfileForApi(user.id);
  if (!profileGate.ok) {
    return { ok: false as const, response: profileGate.response };
  }
  return { ok: true as const, profileId: profileGate.profile.id };
}

export async function GET() {
  const gate = await requireWishlistProfile();
  if (!gate.ok) {
    return gate.response;
  }

  const result = await runDbSafe("wishlist.load", () => loadWishlistView(gate.profileId));
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }
  return NextResponse.json(result.value);
}

export async function POST(request: Request) {
  const gate = await requireWishlistProfile();
  if (!gate.ok) {
    return gate.response;
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: API_ERROR_PT.invalidJson }, { status: 400 });
  }

  const parsed = saveSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const result = await runDbSafe("wishlist.save", () =>
    saveMissingCardsToWishlist(gate.profileId, parsed.data.cards),
  );
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }
  if (result.value.saved === 0) {
    return NextResponse.json(
      { error: "Nenhuma carta reconhecida para guardar." },
      { status: 400 },
    );
  }
  return NextResponse.json(result.value.view);
}

export async function DELETE() {
  const gate = await requireWishlistProfile();
  if (!gate.ok) {
    return gate.response;
  }

  const result = await runDbSafe("wishlist.clear", () => clearWishlist(gate.profileId));
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }
  return NextResponse.json({ ok: true });
}
