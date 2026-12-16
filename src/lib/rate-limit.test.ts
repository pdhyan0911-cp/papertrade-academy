import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, resetRateLimits, sameOrigin } from "./rate-limit";

beforeEach(resetRateLimits);

describe("rateLimit", () => {
  it("allows up to the maximum, then blocks, then recovers after the window", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("u1", 3, 1000, t)).toBe(true);
    expect(rateLimit("u1", 3, 1000, t)).toBe(false);
    expect(rateLimit("u1", 3, 1000, t + 999)).toBe(false);
    expect(rateLimit("u1", 3, 1000, t + 1000)).toBe(true);
  });
  it("counts each key separately", () => {
    expect(rateLimit("a", 1, 1000, 0)).toBe(true);
    expect(rateLimit("a", 1, 1000, 0)).toBe(false);
    expect(rateLimit("b", 1, 1000, 0)).toBe(true);
  });
});

describe("sameOrigin", () => {
  const req = (headers: Record<string, string>) => new Request("https://site.test/api/order", { method: "POST", headers });
  it("accepts requests from the same host and requests with no Origin header", () => {
    expect(sameOrigin(req({ host: "site.test", origin: "https://site.test" }))).toBe(true);
    expect(sameOrigin(req({ host: "site.test" }))).toBe(true);
  });
  it("rejects another site, a lookalike host and junk", () => {
    expect(sameOrigin(req({ host: "site.test", origin: "https://evil.test" }))).toBe(false);
    expect(sameOrigin(req({ host: "site.test", origin: "https://site.test.evil.test" }))).toBe(false);
    expect(sameOrigin(req({ host: "site.test", origin: "not a url" }))).toBe(false);
    expect(sameOrigin(req({ origin: "https://site.test" }))).toBe(false);
  });
  it("trusts the forwarded host that a proxy such as Vercel sets", () => {
    expect(sameOrigin(req({ host: "internal", "x-forwarded-host": "site.test", origin: "https://site.test" }))).toBe(true);
  });
});
