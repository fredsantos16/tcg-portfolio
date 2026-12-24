import { ScanSessionClient } from "@/components/scan-session-client";
import { getServerEnv } from "@/lib/env";

export default function ScanPage() {
  const visionEnabled = Boolean(getServerEnv().OPENAI_API_KEY);

  return (
    <div className="space-y-4">
      <h1 className="page-title">Sessão de scan</h1>
      <p className="text-sm text-muted">
        Adiciona cartas com fotos ou ficheiros de imagem (2–6 de uma vez).
        Confirma cada carta na pesquisa antes de guardar na coleção.
      </p>
      <ScanSessionClient visionEnabled={visionEnabled} />
    </div>
  );
}