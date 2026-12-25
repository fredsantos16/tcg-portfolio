import type { Metadata } from "next";
import { PortfolioOverview } from "@/components/portfolio-overview";
import { getPortfolioValuation, getPortfolioHistory } from "@/lib/portfolio";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Valor · Riftbound | SealedUp",
};

export default async function PortfolioPage() {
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

  const [{ totals }, history] = await Promise.all([
    getPortfolioValuation(profile.id),
    getPortfolioHistory(profile.id),
  ]);

  const points = history.map((row) => ({
    date: String(row.snapshotDate),
    totalEurTrend: Number(row.totalEurTrend),
  }));

  return <PortfolioOverview totals={totals} points={points} />;
}