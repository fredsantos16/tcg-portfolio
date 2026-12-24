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
        Adiciona cartas com fotos ou ficheiros de imagem (2–6 de uma vez).
        Confirma cada carta na pesquisa antes de guardar na coleção.
      </p>
      <ScanSessionClient visionEnabled={visionEnabled} />
    </div>
  );
}