import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getAvailableFinishesByPrintingId } from "@/lib/printings/available-finishes";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const idsParam = url.searchParams.get("ids") ?? "";
  const ids = idsParam
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 24);
  if (ids.length === 0) {
    return NextResponse.json({ finishesByPrintingId: {} });
  }

  const db = getDb();
  const finishesByPrintingId = await getAvailableFinishesByPrintingId(db, ids);
  return NextResponse.json({ finishesByPrintingId });
}