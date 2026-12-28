import type { Metadata } from "next";
import { PortfolioOverview } from "@/components/portfolio-overview";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { getPortfolioValuation, getPortfolioHistory } from "@/lib/portfolio";
import { runDbSafe } from "@/lib/db-errors";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Valor · Riftbound | SealedUp",
};

export default async function PortfolioPage() {
  try {
    return await withDeadline(renderPortfolioPage(), PAGE_DATA_DEADLINE_MS, "portfolio");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderPortfolioPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profileGate = await requireProfileForPage(user.id);
  if (!profileGate.ok) {
    return profileGate.element;
  }
  const profile = profileGate.profile;

  const valuationResult = await runDbSafe("portfolio.valuation", async () => {
    // One connection on Vercel. Run these in order so Valor does not queue
    // behind itself while Amigos and Coleção wait for the same pool.
    const { totals } = await getPortfolioValuation(profile.id);
    const history = await getPortfolioHistory(profile.id);
    return { totals, history };
  });
  if (!valuationResult.ok) {
    return <DatabaseUnavailableMessage hint={valuationResult.failure.userHint} />;
  }

  const points = valuationResult.value.history.map((row) => ({
    date: String(row.snapshotDate),
    totalEurTrend: Number(row.totalEurTrend),
  }));

  return <PortfolioOverview totals={valuationResult.value.totals} points={points} />;
}
