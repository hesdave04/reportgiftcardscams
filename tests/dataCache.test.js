import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Next 14 stores Supabase GETs in its data cache even on force-dynamic routes; stats froze for 8 days (Dec 2026).
for (const route of ["search", "v1/check", "v1/search", "v1/stats", "stats/wall-of-fame", "stats/wall-of-shame", "stats/leaderboard"]) {
  test(`/api/${route} never serves cached database reads`, () => {
    const src = readFileSync(new URL(`../app/api/${route}/route.js`, import.meta.url), "utf8");
    expect(src).toMatch(/^export const fetchCache = "force-no-store"/m);
  });
}
