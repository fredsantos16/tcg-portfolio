import { PortfolioChart } from "@/components/portfolio-chart";
import { computePortfolioTotals, getPortfolioHistory } from "@/lib/portfolio";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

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
    return null;
  }

  const totals = await computePortfolioTotals(profile.id);
  const history = await getPortfolioHistory(profile.id);

  const points = history.map((row) => ({
    date: String(row.snapshotDate),
    totalEurTrend: Number(row.totalEurTrend),
  }));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <p className="text-sm text-zinc-400">Valor actual (EUR trend)</p>
        <p className="text-4xl font-semibold tabular-nums">
          €{totals.totalEurTrend.toFixed(2)}
        </p>
        <p className="mt-1 text-sm text-zinc-500">
          Low: €{totals.totalEurLow.toFixed(2)} · {totals.holdingsCount} linhas
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Histórico</h2>
        <PortfolioChart points={points} />
      </section>
    </div>
  );
}