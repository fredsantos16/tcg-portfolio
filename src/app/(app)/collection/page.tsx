import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { CollectionManager, type CollectionRow } from "@/components/collection-manager";
import { MissingProfileMessage } from "@/components/missing-profile-message";
import { getDb } from "@/db";
import { collectionEntries, printings } from "@/db/schema";
import { computePortfolioTotals } from "@/lib/portfolio";
import { getLatestPricesForPrintings, pickPrice } from "@/lib/pricing";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Coleção · Riftbound | SealedUp",
};

export default async function CollectionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    return <MissingProfileMessage />;
  }

  const db = getDb();
  const holdings = await db
    .select({
      printingId: collectionEntries.printingId,
      finish: collectionEntries.finish,
      quantity: collectionEntries.quantity,
      name: printings.name,
      setCode: printings.setCode,
      imgUrl: printings.imgUrl,
    })
    .from(collectionEntries)
    .innerJoin(printings, eq(printings.id, collectionEntries.printingId))
    .where(eq(collectionEntries.userId, profile.id));

  const printingIds = holdings.map((h) => h.printingId);
  const prices = await getLatestPricesForPrintings(printingIds);
  const totals = await computePortfolioTotals(profile.id);

  const rows: CollectionRow[] = holdings.map((row) => {
    const price = pickPrice(prices, row.printingId, row.finish);
    return {
      ...row,
      eurTrend: price.eurTrend,
    };
  });

  return (
    <CollectionManager
      initialRows={rows}
      initialTotalTrend={totals.totalEurTrend}
    />
  );
}