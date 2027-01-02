import type { Metadata } from "next";
import { CollectionBackupPanel } from "@/components/collection-backup-panel";
import { PageHeader } from "@/components/page-header";
import { PageTimeoutMessage } from "@/components/page-timeout-message";
import {
  PAGE_DATA_DEADLINE_MS,
  isPageDeadlineError,
  withDeadline,
} from "@/lib/page-deadline";
import { requireProfileForPage } from "@/lib/require-profile-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Cópia de segurança · Riftbound | SealedUp",
};

export default async function BackupPage() {
  try {
    return await withDeadline(renderBackupPage(), PAGE_DATA_DEADLINE_MS, "copia");
  } catch (error) {
    if (isPageDeadlineError(error)) {
      return <PageTimeoutMessage />;
    }
    throw error;
  }
}

async function renderBackupPage() {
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

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Cópia de segurança"
        subtitle="Descarrega a tua coleção e a Wishlist, ou restaura um ficheiro. Restaurar substitui o que tens agora, depois de confirmares."
      />
      <CollectionBackupPanel />
    </div>
  );
}
