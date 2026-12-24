import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ScanSessionClient } from "@/components/scan-session-client";
import { getServerEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Scan · Riftbound | SealedUp",
};

export default function ScanPage() {
  const visionEnabled = Boolean(getServerEnv().OPENAI_API_KEY);

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader title="Sessão de scan" />
      <p className="text-sm text-muted">
        Usa a câmara ao vivo para ir capturando cartas ao abrir boosters, ou
        escolhe ficheiros (2–6). Na câmara podes analisar a partir de 1 carta
        (até 6 por lote). Confirma cada carta antes de guardar na coleção.
      </p>
      <ScanSessionClient visionEnabled={visionEnabled} />
    </div>
  );
}