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
    <div className="scan-page min-w-0 space-y-3 md:space-y-4">
      <PageHeader title="Sessão de scan" />
      <p className="hidden text-sm text-muted md:block">
        Modo <strong className="font-medium">Mesa</strong>: uma foto com até 6
        cartas espalhadas — cada uma é encontrada e endireitada
        automaticamente. Modo câmara: captura carta a carta (1–14 por lote). O
        texto é lido gratuitamente no dispositivo; revê o lote antes de guardar
        na coleção.
      </p>
      <p className="text-sm text-muted md:hidden">
        Mesa, câmara ao vivo ou ficheiros. Revê o lote antes de guardar na
        coleção.
      </p>
      <ScanSessionClient visionEnabled={visionEnabled} />
    </div>
  );
}