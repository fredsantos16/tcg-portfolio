import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { scanCandidates, scanSessions } from "@/db/schema";
import {
  addCollectionCopies,
  ensureCollectionCostBasis,
} from "@/lib/collection-cost-basis";
import { upsertTodayPortfolioSnapshot } from "@/lib/portfolio";
import { requireProfileForApi } from "@/lib/require-profile-api";
import { getScanFinishesByPrintingId } from "@/lib/printings/available-finishes";
import { recognizeScanImage } from "@/lib/recognition";
import { createClient } from "@/lib/supabase/server";
import { MAX_LIVE_BATCH } from "@/lib/scan/batch-limits";
import { VERCEL_FUNCTION_BODY_LIMIT_BYTES } from "@/lib/scan/scan-upload";

/** 14 cartas: assinatura da arte + gravação; folga acima do tempo típico. */
export const maxDuration = 60;

const createSchema = z.object({
  images: z
    .array(
      z.object({
        dataUrl: z.string().min(32),
        mimeType: z.string().default("image/jpeg"),
        ocr: z
          .object({
            nameTexts: z.array(z.string().max(200)).max(4).default([]),
            numberTexts: z.array(z.string().max(80)).max(6).default([]),
            looksEmpty: z.boolean().default(false),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(MAX_LIVE_BATCH),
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

  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(contentLength) && contentLength > VERCEL_FUNCTION_BODY_LIMIT_BYTES) {
    return NextResponse.json(
      {
        error:
          "O lote ficou demasiado grande para o servidor. Remove algumas cartas e tenta analisar outra vez.",
      },
      { status: 413 },
    );
  }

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

  try {
    const db = getDb();
    const [session] = await db
      .insert(scanSessions)
      .values({ userId: profile.id, status: "recognizing" })
      .returning();

    const candidates = [];
    for (const image of parsed.data.images) {
      const recognition = await recognizeScanImage({
        imageDataUrl: image.dataUrl,
        mimeType: image.mimeType,
        ocr: image.ocr ?? null,
      });

      const [candidate] = await db
        .insert(scanCandidates)
        .values({
          sessionId: session.id,
          imageDataUrl: image.dataUrl.slice(0, 2_500_000),
          suggestedName: recognition.cardName,
          suggestedPrintingId: recognition.printingId,
          recognitionSource: recognition.source,
          status: "pending",
        })
        .returning({
          id: scanCandidates.id,
          suggestedName: scanCandidates.suggestedName,
          suggestedPrintingId: scanCandidates.suggestedPrintingId,
        });

      candidates.push({ ...candidate, recognition });
    }

    const printingIds = candidates
      .map((c) => c.recognition.printingId)
      .filter((id): id is string => Boolean(id));
    const finishesByPrintingId = await getScanFinishesByPrintingId(db, printingIds);
    const candidatesWithFinishes = candidates.map((c) => ({
      ...c,
      availableFinishes: c.recognition.printingId
        ? (finishesByPrintingId[c.recognition.printingId] ?? ["normal"])
        : [],
    }));

    await db
      .update(scanSessions)
      .set({ status: "confirming" })
      .where(eq(scanSessions.id, session.id));

    return NextResponse.json({
      sessionId: session.id,
      candidates: candidatesWithFinishes,
      finishesByPrintingId,
    });
  } catch (error) {
    console.error("[scan] falha ao analisar o lote", error);
    return NextResponse.json(
      { error: "Não foi possível analisar as imagens. Tenta outra vez." },
      { status: 500 },
    );
  }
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

  await ensureCollectionCostBasis(profile.id);

  for (const item of parsed.data.items) {
    if (item.skip || !item.printingId) {
      skipped += 1;
      await db
        .update(scanCandidates)
        .set({ status: "skipped" })
        .where(eq(scanCandidates.id, item.candidateId));
      continue;
    }

    await addCollectionCopies({
      userId: profile.id,
      printingId: item.printingId,
      finish: item.finish,
      quantity: item.quantity,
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