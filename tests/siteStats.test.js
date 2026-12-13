import { describe, expect, test } from "bun:test";
import { normalizeDays, toLeaderboard, toWallOfShame, loadSiteStats, SiteStatsUnavailable } from "../lib/siteStats.js";

describe("normalizeDays", () => {
  test("maps UI options onto cached windows", () => {
    expect(normalizeDays("30")).toBe(30);
    expect(normalizeDays("90")).toBe(90);
    expect(normalizeDays("180")).toBe(180);
    expect(normalizeDays("365")).toBe(365);
    expect(normalizeDays("9999")).toBe(0);
    expect(normalizeDays("0")).toBe(0);
  });
  test("rounds odd values up and falls back on junk", () => {
    expect(normalizeDays("7")).toBe(30);
    expect(normalizeDays("200")).toBe(365);
    expect(normalizeDays("abc", 180)).toBe(180);
    expect(normalizeDays(null, 365)).toBe(365);
    expect(normalizeDays("-5", 180)).toBe(180);
  });
});

const payload = {
  totalReports: 1200000, totalAmountLost: 5000,
  states: [{ name: "CA", fullName: "California", count: 10, amount: 100 }],
  scamTypes: [{ name: "Phishing", count: 9 }], platforms: [{ name: "Facebook", count: 3 }],
  paymentMethods: [{ name: "Zelle", count: 5 }, { name: "Cash", count: 2 }],
  giftCardBrands: [{ name: "Apple / iTunes", count: 4 }], giftCardSellers: [{ name: "Target", count: 1 }],
  sources: [
    { source: "user_submitted", reports: 5, suspect_name: 2, suspect_email: 0, suspect_phone: 1, suspect_wallet: 0, suspect_username: 0, suspect_website: 0 },
    { source: "submitted", reports: 3, suspect_name: 1, suspect_email: 0, suspect_phone: 0, suspect_wallet: 0, suspect_username: 0, suspect_website: 0 },
    { source: "3p_bbb_scamtracker", reports: 10, suspect_name: 0, suspect_email: 4, suspect_phone: 0, suspect_wallet: 0, suspect_username: 0, suspect_website: 0 },
  ],
};
const stats = { days: 365, payload, computedAt: "2026-12-13T00:00:00Z", stale: false };

test("leaderboard keeps every tab and merges duplicate source labels", () => {
  const r = toLeaderboard(stats);
  expect(r.states).toHaveLength(1);
  expect(r.giftCardBrands[0].name).toBe("Apple / iTunes");
  expect(r.financialInstitutions.map((x) => x.name)).toEqual(["Zelle"]);
  expect(r.sources[0].label).toBe("BBB Scam Tracker");
  const us = r.sources.find((s) => s.label === "User Submitted");
  expect(us.reports).toBe(8);
  expect(us.suspect_name).toBe(3);
  expect(r.dataTypes.map((d) => d.key)).toEqual(["suspect_name", "suspect_email", "suspect_phone"]);
  expect(r.meta.totalReports).toBe(1200000);
});

test("wall of shame exposes full totals, not a 1,000-row sample", () => {
  const r = toWallOfShame(stats);
  expect(r.totalReports).toBe(1200000);
  expect(r.brands).toHaveLength(1);
  expect(r.sellers[0].name).toBe("Target");
});

function fakeSupa(result) {
  const q = { select: () => q, eq: () => q, maybeSingle: async () => result };
  return { from: () => q };
}

test("loadSiteStats throws instead of returning empty data", async () => {
  await expect(loadSiteStats(fakeSupa({ data: null, error: null }), "30")).rejects.toBeInstanceOf(SiteStatsUnavailable);
  await expect(loadSiteStats(fakeSupa({ data: null, error: { message: "boom" } }), "30")).rejects.toBeInstanceOf(SiteStatsUnavailable);
});

test("loadSiteStats flags stale caches", async () => {
  const old = new Date(Date.now() - 20 * 36e5).toISOString();
  const r = await loadSiteStats(fakeSupa({ data: { payload, computed_at: old }, error: null }), "9999");
  expect(r.days).toBe(0);
  expect(r.stale).toBe(true);
});
