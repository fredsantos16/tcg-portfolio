import { NextResponse } from "next/server";
import { runCatalogSync } from "@/lib/sync/run-catalog-sync";

export async function POST(request: Request) {
  const secret = process.env.SYNC_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Sync is not configured" },
      { status: 503 },
    );
  }

  const auth = request.headers.get("authorization");
  const headerSecret = request.headers.get("x-sync-secret");
  const token =
    auth?.startsWith("Bearer ") ? auth.slice(7) : headerSecret;

  if (token !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runCatalogSync();
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}