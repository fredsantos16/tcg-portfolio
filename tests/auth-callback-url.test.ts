import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAuthCallbackUrl } from "../src/lib/auth-callback-url";

describe("buildAuthCallbackUrl", () => {
  it("builds login callback without invite", () => {
    const url = buildAuthCallbackUrl("https://tcg-portfolio-ebon.vercel.app", "login");
    assert.equal(url, "https://tcg-portfolio-ebon.vercel.app/auth/callback?mode=login");
  });

  it("strips trailing slash from origin", () => {
    const url = buildAuthCallbackUrl("http://localhost:3000/", "login");
    assert.equal(url, "http://localhost:3000/auth/callback?mode=login");
  });

  it("includes normalized invite for register", () => {
    const url = buildAuthCallbackUrl(
      "http://localhost:3000",
      "register",
      " friends2025 ",
    );
    assert.equal(
      url,
      "http://localhost:3000/auth/callback?mode=register&invite=FRIENDS2025",
    );
  });

  it("omits invite param when register has no code", () => {
    const url = buildAuthCallbackUrl("http://localhost:3000", "register");
    assert.equal(url, "http://localhost:3000/auth/callback?mode=register");
  });
});