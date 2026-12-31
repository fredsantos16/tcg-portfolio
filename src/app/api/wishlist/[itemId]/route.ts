import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";
import { deleteWishlistItem, loadWishlistView } from "@/lib/wishlist/store";

type Params = { params: Promise<{ itemId: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const { itemId } = await params;
  if (!isUuid(itemId)) {
    return NextResponse.json({ error: "Carta não encontrada." }, { status: 404 });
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

  const result = await runDbSafe("wishlist.delete", async () => {
    const deleted = await deleteWishlistItem(profileGate.profile.id, itemId);
    if (!deleted) {
      return null;
    }
    return loadWishlistView(profileGate.profile.id);
  });
  if (!result.ok) {
    return databaseUnavailableResponse(result.failure);
  }
  if (!result.value) {
    return NextResponse.json({ error: "Carta não encontrada." }, { status: 404 });
  }
  return NextResponse.json(result.value);
}
