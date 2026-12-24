import type { Metadata } from "next";
import { MissingProfileMessage } from "@/components/missing-profile-message";
import { PortfolioOverview } from "@/components/portfolio-overview";
import { getPortfolioValuation, getPortfolioHistory } from "@/lib/portfolio";
import { getProfile } from "@/lib/profiles";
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

  const profile = await getProfile(user.id);
  if (!profile) {
    return <MissingProfileMessage />;
  }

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