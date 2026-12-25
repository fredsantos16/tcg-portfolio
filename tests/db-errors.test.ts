import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyDbError, redactSecrets } from "../src/lib/db-errors";

describe("db-errors", () => {
  it("classifies postgres.js Failed query as connection", () => {
    const failure = classifyDbError(
      new Error(
        "Failed query: select id from profiles where profiles.id = $1",
      ),
    );
    assert.equal(failure.reason, "connection");
    assert.match(failure.userHint, /DATABASE_URL/i);
  });

  it("classifies missing DATABASE_URL", () => {
    const failure = classifyDbError(new Error("DATABASE_URL is not set"));
    assert.equal(failure.reason, "not_configured");
  });

  it("redacts connection strings from messages", () => {
    const text = redactSecrets(
      "connect postgresql://postgres:secret@db.x.supabase.co:5432/postgres failed",
    );
    assert.equal(text.includes("secret"), false);
    assert.match(text, /postgresql:\/\/\*\*\*/);
  });
});