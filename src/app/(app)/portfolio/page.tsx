import type { Metadata } from "next";
import { MissingProfileMessage } from "@/components/missing-profile-message";
import { PageHeader } from "@/components/page-header";
import { PortfolioChart } from "@/components/portfolio-chart";
import { computePortfolioTotals, getPortfolioHistory } from "@/lib/portfolio";
import { formatEurPt } from "@/lib/format";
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

  const totals = await computePortfolioTotals(profile.id);
  const history = await getPortfolioHistory(profile.id);

  const points = history.map((row) => ({
    date: String(row.snapshotDate),
    totalEurTrend: Number(row.totalEurTrend),
  }));

  const hasValue = totals.holdingsCount > 0;

  return (
    <div className="min-w-0 space-y-8">
      <PageHeader
        title="Valor da coleção"
        subtitle="Estimativa com base em preços EUR Cardmarket (trend) em cache — não é cotação em tempo real."
      />
      <section className="summary-teal-band">
        <p className="summary-label font-display">Total estimado</p>
        <p className="font-hero mt-1 text-3xl text-brand-off-white sm:text-4xl">
          {hasValue ? formatEurPt(totals.totalEurTrend) : "Sem cartas com preço"}
        </p>
        <p className="summary-label mt-2">
          Mínimo estimado: {formatEurPt(totals.totalEurLow)} ·{" "}
          {totals.holdingsCount === 1
            ? "1 linha na coleção"
            : `${totals.holdingsCount} linhas na coleção`}
        </p>
      </section>
      <section>
        <h2 className="font-display mb-3 text-brand-teal">Histórico</h2>
        <PortfolioChart points={points} />
      </section>
    </div>
  );
}