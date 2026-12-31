import type { Metadata } from "next";
import { DeckChecker } from "@/components/deck-checker";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import {
  PAGE_DATA_DEADLINE_MS,
  isPageDeadlineError,
  withDeadline,
} from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Verificar decklist · Riftbound | SealedUp",
};

export default async function DeckPage() {
  try {
    return await withDeadline(renderDeckPage(), PAGE_DATA_DEADLINE_MS, "deck");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderDeckPage() {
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

  return <DeckChecker />;
}
