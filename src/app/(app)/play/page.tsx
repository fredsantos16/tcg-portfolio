import type { Metadata } from "next";
import { PlayHub } from "@/components/play/play-hub";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import { runDbSafe } from "@/lib/db-errors";
import { listPlayCatalog, listSavedPlayMatches } from "@/lib/play/persist";
import {
  RIFTBOUND_BATTLEFIELD_NAMES,
  RIFTBOUND_LEGEND_NAMES,
} from "@/lib/play/riftbound-names";
import { summarizePlayStats } from "@/lib/play/stats";
import { PAGE_DATA_DEADLINE_MS, isPageDeadlineError, withDeadline } from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Play · Riftbound | SealedUp",
};

export default async function PlayPage() {
  try {
    return await withDeadline(renderPlayPage(), PAGE_DATA_DEADLINE_MS, "play");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderPlayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profileGate = await requireProfileForPage(user.id);
  if (!profileGate.ok) {
    return profileGate.element;
  }
  const profile = profileGate.profile;

  const dataResult = await runDbSafe("play.page", async () => {
    // Uma ligação de cada vez na Vercel, como no Valor.
    const matches = await listSavedPlayMatches(profile.id);
    const catalog = await listPlayCatalog();
    return { matches, catalog };
  });

  if (!dataResult.ok) {
    if (dataResult.failure.reason === "query") {
      return (
        <PlayHub
          userId={profile.id}
          initialMatches={[]}
          initialStats={summarizePlayStats([])}
          catalog={{
            legends: [...RIFTBOUND_LEGEND_NAMES],
            battlefields: [...RIFTBOUND_BATTLEFIELD_NAMES],
          }}
          migrationHint="Para guardar o histórico, aplica a migração da base de dados (`npm run db:migrate`, ficheiro `0005_play_matches`)."
        />
      );
    }
    return <DatabaseUnavailableMessage hint={dataResult.failure.userHint} />;
  }

  return (
    <PlayHub
      userId={profile.id}
      initialMatches={dataResult.value.matches}
      initialStats={summarizePlayStats(dataResult.value.matches)}
      catalog={dataResult.value.catalog}
    />
  );
}
