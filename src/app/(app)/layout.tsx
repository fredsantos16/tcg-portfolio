export const dynamic = "force-dynamic";

import { AppShell } from "@/components/app-shell";
import { PAGE_DATA_DEADLINE_MS, withDeadline } from "@/lib/page-deadline";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let email: string | null | undefined;
  try {
    email = await withDeadline(readSessionEmail(), PAGE_DATA_DEADLINE_MS, "app-layout");
  } catch {
    // The page below still loads its own session. A hung layout lookup must
    // not keep the route fallback on screen.
    email = undefined;
  }

  return <AppShell email={email}>{children}</AppShell>;
}

async function readSessionEmail(): Promise<string | null | undefined> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.email;
}
