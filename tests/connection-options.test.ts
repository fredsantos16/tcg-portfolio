import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeDatabaseUrl,
  shouldRequireSsl,
} from "../src/db/connection-options";

describe("connection-options", () => {
  it("requires SSL for Supabase hosts without explicit sslmode", () => {
    assert.equal(
      shouldRequireSsl("postgresql://u:p@db.abc.supabase.co:5432/postgres"),
      true,
    );
  });

  it("requires SSL for Neon hosts", () => {
    assert.equal(
      shouldRequireSsl("postgresql://u:p@ep-cool.neon.tech/neondb"),
      true,
    );
  });

  it("describeDatabaseUrl masks password", () => {
    const described = describeDatabaseUrl(
      "postgresql://postgres:topsecret@aws.pooler.supabase.com:6543/postgres?pgbouncer=true",
    );
    assert.equal(described.includes("topsecret"), false);
    assert.match(described, /6543/);
  });
});