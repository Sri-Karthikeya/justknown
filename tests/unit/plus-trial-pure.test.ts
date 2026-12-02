import { afterEach, describe, expect, it, vi } from "vitest";
import { computeEntitlement } from "../../src/lib/entitlement-core";
import { getRateLimitWindow } from "../../src/lib/rate-limit-core";
import { normalizeEmail } from "../../src/lib/trial";
import { safeNext } from "../../src/lib/trial-client";
import {
  getEffectivePlan,
  hasActivePlusPaymentGrant,
  type PlatformConfig,
} from "../../src/types";

const NOW = 1_800_000_000_000;
const config = { plans: { plus: true } } as PlatformConfig;

function paymentGrant(overrides: Record<string, unknown> = {}) {
  return {
    plan: "plus",
    startsAt: NOW - 1_000,
    ...overrides,
  };
}

describe("computeEntitlement payment grants", () => {
  it.each([
    ["explicit lifetime flag", paymentGrant({ lifetime: true, expiresAt: NOW - 1 }), true],
    ["missing expiry", paymentGrant(), true],
    ["null expiry", paymentGrant({ expiresAt: null }), true],
    ["active numeric expiry", paymentGrant({ expiresAt: NOW + 1 }), false],
  ])("keeps %s active", (_label, grant, lifetime) => {
    const result = computeEntitlement(null, null, { "7": grant }, config, NOW);

    expect(result.effectivePlan).toBe("plus");
    expect(result.plusLifetime).toBe(lifetime);
    expect(result.sources).toHaveLength(1);
  });

  it("expires only a numeric expiry at or before now", () => {
    for (const expiresAt of [NOW, NOW - 1]) {
      const result = computeEntitlement(null, null, { "7": paymentGrant({ expiresAt }) }, config, NOW);
      expect(result.effectivePlan).toBe("free");
    }

    const malformed = computeEntitlement(
      null,
      null,
      { "7": paymentGrant({ expiresAt: "not-a-timestamp" }) },
      config,
      NOW
    );
    expect(malformed.effectivePlan).toBe("free");
  });

  it.each([undefined, null])("treats revokedAt=%s as not revoked", (revokedAt) => {
    const grant = paymentGrant({ expiresAt: NOW + 1, revokedAt });
    expect(computeEntitlement(null, null, { "7": grant }, config, NOW).effectivePlan).toBe("plus");
  });

  it("ignores a non-null revokedAt", () => {
    const grant = paymentGrant({ expiresAt: NOW + 1, revokedAt: NOW });
    expect(computeEntitlement(null, null, { "7": grant }, config, NOW).effectivePlan).toBe("free");
  });
});

describe("client payment grant parity", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ["lifetime flag", { lifetime: true, expiresAt: NOW - 1 }],
    ["missing expiry", {}],
    ["null expiry", { expiresAt: null }],
  ])("grants Plus for %s", (_label, fields) => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(getEffectivePlan(undefined, undefined, { "7": paymentGrant(fields) as any })).toBe("plus");
  });

  it("rejects expired and revoked grants", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(getEffectivePlan(undefined, undefined, {
      "7": paymentGrant({ expiresAt: NOW }),
      "8": paymentGrant({ expiresAt: NOW + 10, revokedAt: 1 }),
    } as any)).toBe("free");
  });

  it.each([undefined, null])("does not treat revokedAt=%s as revoked", (revokedAt) => {
    expect(hasActivePlusPaymentGrant({
      "7": paymentGrant({ expiresAt: NOW + 1, revokedAt }) as any,
    }, NOW)).toBe(true);
  });

  it("uses the same lifetime and expiration rules for Plus feature-flag fallback", () => {
    expect(hasActivePlusPaymentGrant({
      "7": paymentGrant({ lifetime: true, expiresAt: NOW - 1 }) as any,
    }, NOW)).toBe(true);
    expect(hasActivePlusPaymentGrant({
      "7": paymentGrant({ expiresAt: NOW }) as any,
    }, NOW)).toBe(false);
  });
});

describe("normalizeEmail", () => {
  it("normalizes Gmail aliases and googlemail.com", () => {
    expect(normalizeEmail(" A.B+trial@googlemail.com ")).toBe("ab@gmail.com");
  });

  it("removes plus aliases on non-Gmail domains as specified by the trial claim policy", () => {
    expect(normalizeEmail("Student+trial@example.com")).toBe("student@example.com");
  });
});

describe("safeNext", () => {
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/admin", "/dashboard:bad"]) (
    "rejects unsafe path %s",
    (value) => expect(safeNext(value)).toBe("/dashboard")
  );

  it("keeps an allowed local destination and its query", () => {
    expect(safeNext("/tests/daily?branch=ECE")).toBe("/tests/daily?branch=ECE");
  });
});

describe("rate limit window math", () => {
  it("floors timestamps into fixed windows and computes retry time", () => {
    expect(getRateLimitWindow(125_999, 60)).toEqual({
      windowEpoch: 120,
      windowStart: new Date(120_000),
      retryAfterSec: 55,
    });
  });

  it("starts a fresh window exactly on a boundary", () => {
    expect(getRateLimitWindow(120_000, 60)).toEqual({
      windowEpoch: 120,
      windowStart: new Date(120_000),
      retryAfterSec: 60,
    });
  });
});
