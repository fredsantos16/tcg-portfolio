import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  collectionEntries,
  printings,
  scanCandidates,
  scanSessions,
} from "@/db/schema";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { recognizeCardFromImage } from "@/lib/vision";
import { createClient } from "@/lib/supabase/server";

const createSchema = z.object({
  images: z
    .array(
      z.object({
        dataUrl: z.string().min(32),
        mimeType: z.string().default("image/jpeg"),
      }),
    )
    .min(1)
    .max(12),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const db = getDb();
  const [session] = await db
    .insert(scanSessions)
    .values({ userId: profile.id, status: "recognizing" })
    .returning();

  const candidates = [];
  for (const image of parsed.data.images) {
    const suggestions = await recognizeCardFromImage(
      image.dataUrl,
      image.mimeType,
    );
    const suggestedName = suggestions[0]?.cardName ?? null;

    let suggestedPrintingId: string | null = null;
    if (suggestedName) {
      const [match] = await db
        .select({ id: printings.id })
        .from(printings)
        .where(sql`${printings.searchText} ILIKE ${`%${suggestedName.toLowerCase()}%`}`)
        .limit(1);
      suggestedPrintingId = match?.id ?? null;
    }

    const [candidate] = await db
      .insert(scanCandidates)
      .values({
        sessionId: session.id,
        imageDataUrl: image.dataUrl.slice(0, 2_500_000),
        suggestedName,
        suggestedPrintingId,
        recognitionSource: suggestions[0]?.source ?? "manual",
        status: "pending",
      })
      .returning();

    candidates.push({ ...candidate, suggestions });
  }

  await db
    .update(scanSessions)
    .set({ status: "confirming" })
    .where(eq(scanSessions.id, session.id));

  return NextResponse.json({ sessionId: session.id, candidates });
}

const confirmSchema = z.object({
  sessionId: z.string().uuid(),
  items: z.array(
    z.object({
      candidateId: z.string().uuid(),
      printingId: z.string().uuid().optional(),
      finish: z.enum(["normal", "foil"]).default("normal"),
      quantity: z.number().int().min(1).max(99),
      skip: z.boolean().optional(),
    }),
  ),
});

export async function PUT(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = confirmSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const db = getDb();
  const [session] = await db
    .select()
    .from(scanSessions)
    .where(eq(scanSessions.id, parsed.data.sessionId))
    .limit(1);

  if (!session || session.userId !== profile.id) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  let added = 0;
  let skipped = 0;

  for (const item of parsed.data.items) {
    if (item.skip || !item.printingId) {
      skipped += 1;
      await db
        .update(scanCandidates)
        .set({ status: "skipped" })
        .where(eq(scanCandidates.id, item.candidateId));
      continue;
    }

    const [existing] = await db
      .select()
      .from(collectionEntries)
      .where(
        and(
          eq(collectionEntries.userId, profile.id),
          eq(collectionEntries.printingId, item.printingId),
          eq(collectionEntries.finish, item.finish),
        ),
      )
      .limit(1);

    const nextQty = (existing?.quantity ?? 0) + item.quantity;

    await db
      .insert(collectionEntries)
      .values({
        userId: profile.id,
        printingId: item.printingId,
        finish: item.finish,
        quantity: nextQty,
      })
      .onConflictDoUpdate({
        target: [
          collectionEntries.userId,
          collectionEntries.printingId,
          collectionEntries.finish,
        ],
        set: { quantity: nextQty, updatedAt: new Date() },
      });

    await db
      .update(scanCandidates)
      .set({
        status: "confirmed",
        confirmedPrintingId: item.printingId,
        finish: item.finish,
        quantity: item.quantity,
      })
      .where(eq(scanCandidates.id, item.candidateId));
    added += 1;
  }

  await db
    .update(scanSessions)
    .set({ status: "completed", completedAt: new Date() })
    .where(eq(scanSessions.id, session.id));

  const { totals } = await upsertTodayPortfolioSnapshot(profile.id);
  return NextResponse.json({ ok: true, added, skipped, totals });
}