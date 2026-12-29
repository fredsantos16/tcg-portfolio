import { NextResponse } from "next/server";
import { API_ERROR_PT } from "@/lib/api-messages-pt";
import { runDbSafe } from "@/lib/db-errors";
import { listPlayCatalog } from "@/lib/play/persist";
import {
  RIFTBOUND_BATTLEFIELD_NAMES,
  RIFTBOUND_LEGEND_NAMES,
} from "@/lib/play/riftbound-names";
import {
  databaseUnavailableResponse,
  requireProfileForApi,
} from "@/lib/require-profile-api";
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

  const catalogResult = await runDbSafe("play.catalog", listPlayCatalog);
  if (!catalogResult.ok) {
    if (catalogResult.failure.reason === "query") {
      return NextResponse.json({
        legends: [...RIFTBOUND_LEGEND_NAMES],
        battlefields: [...RIFTBOUND_BATTLEFIELD_NAMES],
      });
    }
    return databaseUnavailableResponse(catalogResult.failure);
  }

  return NextResponse.json(catalogResult.value);
}
