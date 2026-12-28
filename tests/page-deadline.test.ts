import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PageDeadlineError,
  isPageDeadlineError,
  withDeadline,
} from "../src/lib/page-deadline";

describe("page deadline", () => {
  it("returns the value when the work finishes in time", async () => {
    const value = await withDeadline(Promise.resolve("ok"), 50, "collection");
    assert.equal(value, "ok");
  });

  it("rejects when the work does not finish", async () => {
    await assert.rejects(
      () => withDeadline(new Promise(() => {}), 20, "portfolio"),
      (error: unknown) => {
        assert.equal(isPageDeadlineError(error), true);
        assert.equal(error instanceof PageDeadlineError, true);
        return true;
      },
    );
  });
});
