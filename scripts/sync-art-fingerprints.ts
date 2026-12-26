import "./load-env";
import { refreshArtFingerprints } from "../src/lib/sync/art-fingerprints";

/**
 * Calcula todas as assinaturas da arte em falta, direto na base de dados
 * (útil logo a seguir à migração, sem esperar pelo sync diário).
 */
async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  let totalUpdated = 0;
  let totalFailed = 0;
  for (;;) {
    const result = await refreshArtFingerprints({ limit: 200, timeBudgetMs: 5 * 60_000 });
    totalUpdated += result.updated;
    totalFailed += result.failed;
    console.log(
      `+${result.updated} atualizadas, ${result.failed} falhadas, ${result.skipped} adiadas, ${result.remaining} por fazer`,
    );
    for (const message of result.errors) {
      console.warn(`  falhou ${message}`);
    }
    if (result.remaining === 0 || result.updated + result.failed === 0) {
      break;
    }
  }
  console.log(`Concluído: ${totalUpdated} atualizadas, ${totalFailed} falhadas.`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Art fingerprint refresh failed:", error);
  process.exit(1);
});
