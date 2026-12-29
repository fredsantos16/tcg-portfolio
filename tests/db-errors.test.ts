import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyDbError, redactSecrets } from "../src/lib/db-errors";

describe("db-errors", () => {
  it("classifies a wrapped missing relation as a schema error, not a connection error", () => {
    const cause = Object.assign(
      new Error('relation "play_matches" does not exist'),
      { code: "42P01" },
    );
    const wrapped = new Error(
      'Failed query: select id from play_matches where play_matches.user_id = $1\nparams: abc',
    );
    wrapped.cause = cause;
    const failure = classifyDbError(wrapped);
    assert.equal(failure.reason, "query");
    assert.match(failure.userHint, /migrações/i);
    assert.equal(failure.userHint.includes("DATABASE_URL"), false);
  });

  it("does not treat a bare Failed query as a DATABASE_URL outage", () => {
    const failure = classifyDbError(
      new Error(
        "Failed query: select id from profiles where profiles.id = $1",
      ),
    );
    assert.equal(failure.reason, "query");
    assert.equal(failure.userHint.includes("DATABASE_URL"), false);
  });

  it("still classifies a refused connection", () => {
    const failure = classifyDbError(new Error("connect ECONNREFUSED 127.0.0.1:5432"));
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