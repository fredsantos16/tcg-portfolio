export const dynamic = "force-dynamic";

import { AppShell } from "@/components/app-shell";
import { PAGE_DATA_DEADLINE_MS, withDeadline } from "@/lib/page-deadline";
import { lookupProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let email: string | null | undefined;
  let displayName: string | null | undefined;
  try {
    const session = await withDeadline(
      readSessionAccount(),
      PAGE_DATA_DEADLINE_MS,
      "app-layout",
    );
    email = session.email;
    displayName = session.displayName;
  } catch {
    // The page below still loads its own session. A hung layout lookup must
    // not keep the route fallback on screen.
    email = undefined;
    displayName = undefined;
  }

  return (
    <AppShell email={email} displayName={displayName}>
      {children}
    </AppShell>
  );
}

async function readSessionAccount(): Promise<{
  email: string | null | undefined;
  displayName: string | null | undefined;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { email: null, displayName: null };
  }
  const lookup = await lookupProfile(user.id);
  return {
    email: user.email,
    displayName: lookup.ok ? (lookup.profile?.displayName ?? null) : undefined,
  };
}
