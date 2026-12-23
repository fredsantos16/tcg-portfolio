import { ScanSessionClient } from "@/components/scan-session-client";

export default function ScanPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Sessão de scan</h1>
      <p className="text-sm text-muted">
        Tira uma foto com várias cartas ou envia recortes — confirma tudo antes de
        adicionar.
      </p>
      <ScanSessionClient />
    </div>
  );
}