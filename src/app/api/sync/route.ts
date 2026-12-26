import { NextResponse } from "next/server";
import { rejectUnauthorizedSync } from "@/lib/sync/sync-auth";
import { runCatalogSync } from "@/lib/sync/run-catalog-sync";

export async function POST(request: Request) {
  const rejected = rejectUnauthorizedSync(request);
  if (rejected) {
    return rejected;
  }

  try {
    const result = await runCatalogSync();
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
