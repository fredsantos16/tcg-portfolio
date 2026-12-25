import assert from "node:assert/strict";
import { describe, it } from "node:test";

/** Mirrors post-exchange invite resolution in auth/callback (Google OAuth-safe). */
function resolveInviteToUse(
  inviteCode: string | null,
  userMetadata: Record<string, unknown> | null | undefined,
): string | undefined {
  const userMeta = (userMetadata ?? {}) as { invite_code?: string };
  return inviteCode ?? userMeta.invite_code ?? undefined;
}

describe("auth callback user_metadata", () => {
  it("does not throw when user_metadata is null (Google OAuth login)", () => {
    assert.equal(resolveInviteToUse(null, null), undefined);
  });

  it("reads invite_code from metadata when query invite missing", () => {
    assert.equal(
      resolveInviteToUse(null, { invite_code: "FRIENDS2025" }),
      "FRIENDS2025",
    );
  });

  it("prefers query invite over metadata", () => {
    assert.equal(
      resolveInviteToUse("FROM_QUERY", { invite_code: "FROM_META" }),
      "FROM_QUERY",
    );
  });
});