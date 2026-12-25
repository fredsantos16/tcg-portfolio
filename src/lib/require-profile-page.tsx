import type { ReactElement } from "react";
import { DatabaseUnavailableMessage } from "@/components/database-unavailable-message";
import { MissingProfileMessage } from "@/components/missing-profile-message";
import { lookupProfile, type ProfileRow } from "@/lib/profiles";

type PageProfileResult =
  | { ok: true; profile: ProfileRow }
  | { ok: false; element: ReactElement };

export async function requireProfileForPage(
  userId: string,
  options?: { fromCallback?: boolean },
): Promise<PageProfileResult> {
  const lookup = await lookupProfile(userId);
  if (!lookup.ok) {
    return {
      ok: false,
      element: (
        <DatabaseUnavailableMessage
          hint={lookup.failure.userHint}
          fromCallback={options?.fromCallback}
        />
      ),
    };
  }
  if (!lookup.profile) {
    return { ok: false, element: <MissingProfileMessage /> };
  }
  return { ok: true, profile: lookup.profile };
}