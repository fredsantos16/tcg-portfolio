import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import { getPriceHistoryForPrinting } from "@/lib/price-history";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";

export async function GET(request: Request) {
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

  const printingId = new URL(request.url).searchParams.get("printingId") ?? "";
  if (!isUuid(printingId)) {
    return NextResponse.json({ error: API_ERROR_PT.invalidRequest }, { status: 400 });
  }

  const historyResult = await runDbSafe("printings.priceHistory", async () =>
    getPriceHistoryForPrinting(printingId),
  );
  if (!historyResult.ok) {
    return databaseUnavailableResponse(historyResult.failure);
  }

  return NextResponse.json({ series: historyResult.value });
}
