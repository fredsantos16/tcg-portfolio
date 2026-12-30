import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { CollectionManager, type CollectionRow } from "@/components/collection-manager";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { getDb } from "@/db";
import { collectionEntries, printings } from "@/db/schema";
import {
  ensureCollectionCostBasis,
  getHoldingEvents,
} from "@/lib/collection-cost-basis";
import { runDbSafe } from "@/lib/db-errors";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";
import { getScanFinishesByPrintingId } from "@/lib/printings/available-finishes";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Coleção · Riftbound | SealedUp",
};

type Props = {
  searchParams: Promise<{ db?: string; snapshot?: string }>;
};

export default async function CollectionPage({ searchParams }: Props) {
  try {
    return await withDeadline(
      renderCollectionPage(searchParams),
      PAGE_DATA_DEADLINE_MS,
      "collection",
    );
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderCollectionPage(searchParams: Props["searchParams"]) {
  const { db: dbQuery } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profileGate = await requireProfileForPage(user.id, {
    fromCallback: dbQuery === "unavailable",
  });
  if (!profileGate.ok) {
    return profileGate.element;
  }
  const profile = profileGate.profile;

  const basisResult = await runDbSafe("collection.costBasis", async () => {
    // As cópias que já existiam recebem o trend deste momento, como no Valor.
    await ensureCollectionCostBasis(profile.id);
  });
  if (!basisResult.ok) {
    return (
      <DatabaseUnavailableMessage
        hint={basisResult.failure.userHint}
        fromCallback={dbQuery === "unavailable"}
      />
    );
  }

  const holdingsResult = await runDbSafe("collection.holdings", async () => {
    const db = getDb();
    return db
      .select({
        printingId: collectionEntries.printingId,
        oracleId: printings.oracleId,
        game: printings.game,
        finish: collectionEntries.finish,
        quantity: collectionEntries.quantity,
        name: printings.name,
        setCode: printings.setCode,
        setName: printings.setName,
        imgUrl: printings.imgUrl,
        cardType: printings.cardType,
        collectorNumber: printings.collectorNumber,
        riftboundId: printings.riftboundId,
        rarity: printings.rarity,
      })
      .from(collectionEntries)
      .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
      .where(eq(collectionEntries.userId, profile.id));
  });
  if (!holdingsResult.ok) {
    return (
      <DatabaseUnavailableMessage
        hint={holdingsResult.failure.userHint}
        fromCallback={dbQuery === "unavailable"}
      />
    );
  }
  const holdings = holdingsResult.value;

  const printingIds = holdings.map((h) => h.printingId);
  const extrasResult = await runDbSafe("collection.prices", async () => {
    const db = getDb();
    const prices = await getLatestPricesForPrintings(printingIds);
    const finishes = await getScanFinishesByPrintingId(db, printingIds);
    const holdingEvents = await getHoldingEvents(profile.id);
    return { prices, finishes, holdingEvents };
  });
  if (!extrasResult.ok) {
    return (
      <DatabaseUnavailableMessage
        hint={extrasResult.failure.userHint}
        fromCallback={dbQuery === "unavailable"}
      />
    );
  }
  const { prices, finishes, holdingEvents } = extrasResult.value;

  const rows: CollectionRow[] = holdings.map((row) => {
    const price = pickPrice(prices, row.printingId, row.finish);
    return {
      ...row,
      eurTrend: price.eurTrend,
      availableFinishes: finishes[row.printingId] ?? [row.finish],
    };
  });

  return <CollectionManager initialRows={rows} initialHoldingEvents={holdingEvents} />;
}
