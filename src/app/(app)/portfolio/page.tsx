import { PageHeader } from "@/components/page-header";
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
      <PageHeader title="Valor da coleção" />
      <section className="card">
        <p className="text-sm text-muted">Valor actual (EUR trend)</p>
        <p className="text-4xl font-semibold tabular-nums">
          €{totals.totalEurTrend.toFixed(2)}
        </p>
        <p className="mt-1 text-sm text-muted">
          Mínimo estimado: €{totals.totalEurLow.toFixed(2)} ·{" "}
          {totals.holdingsCount} linhas na coleção
        </p>
      </section>
      <section>
        <h2 className="font-display mb-3 text-lg">Histórico</h2>
        <PortfolioChart points={points} />
      </section>
    </div>
  );
}