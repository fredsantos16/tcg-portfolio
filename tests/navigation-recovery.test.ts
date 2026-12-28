import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NAV_COMMIT_FALLBACK_MS,
  NAV_LOADING_FALLBACK_MS,
  destinationReady,
  shouldRecoverNavigation,
} from "../src/lib/navigation-recovery";

describe("navigation recovery", () => {
  it("treats a committed URL with the loading fallback still visible as unfinished", () => {
    assert.equal(destinationReady("/portfolio", "/portfolio", true), false);
    assert.equal(
      shouldRecoverNavigation({
        pathname: "/portfolio",
        href: "/portfolio",
        loadingVisible: true,
        elapsedMs: NAV_LOADING_FALLBACK_MS - 1,
      }),
      false,
    );
    assert.equal(
      shouldRecoverNavigation({
        pathname: "/portfolio",
        href: "/portfolio",
        loadingVisible: true,
        elapsedMs: NAV_LOADING_FALLBACK_MS,
      }),
      true,
    );
  });

  it("does not reload once the destination page has replaced the loading fallback", () => {
    assert.equal(destinationReady("/portfolio", "/portfolio", false), true);
    assert.equal(
      shouldRecoverNavigation({
        pathname: "/portfolio",
        href: "/portfolio",
        loadingVisible: false,
        elapsedMs: NAV_LOADING_FALLBACK_MS + 1000,
      }),
      false,
    );
  });

  it("falls back sooner when the URL never changes", () => {
    assert.equal(
      shouldRecoverNavigation({
        pathname: "/collection",
        href: "/portfolio",
        loadingVisible: false,
        elapsedMs: NAV_COMMIT_FALLBACK_MS,
      }),
      true,
    );
  });
});
