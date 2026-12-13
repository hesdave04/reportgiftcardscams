// lib/siteStats.js
// Public stats for /leaderboard and /wall-of-shame.
//
// Aggregation runs inside Postgres over every report (public.refresh_site_stats, pg_cron every
// 3h) and lands in site_stats_cache. Never aggregate raw rows here: PostgREST caps each request
// at 1,000 rows, which is how both pages ended up showing ~0.1% of the data (Dec 2026).

export const WINDOWS = [30, 90, 180, 365, 0]; // 0 = all time
export const STALE_AFTER_HOURS = 12;

/** Map any ?days= value onto a cached window. 0, 9999 and anything over a year = all time. */
export function normalizeDays(raw, fallback = 180) {
  let d = parseInt(raw ?? "", 10);
  if (!Number.isFinite(d) || d < 0) d = fallback;
  if (d === 0 || d > 365) return 0;
  return WINDOWS.find((w) => w !== 0 && w >= d) ?? 0;
}

export class SiteStatsUnavailable extends Error {}

export async function loadSiteStats(supa, rawDays, fallback) {
  const days = normalizeDays(rawDays, fallback);
  const { data, error } = await supa
    .from("site_stats_cache")
    .select("payload, computed_at")
    .eq("stat", "public_stats")
    .eq("days", days)
    .maybeSingle();
  if (error) throw new SiteStatsUnavailable(`stats cache read failed: ${error.message}`);
  if (!data?.payload) throw new SiteStatsUnavailable(`no cached stats for days=${days}`);
  const computedAt = data.computed_at;
  const ageHours = (Date.now() - new Date(computedAt).getTime()) / 36e5;
  return { days, payload: data.payload, computedAt, stale: ageHours > STALE_AFTER_HOURS };
}

const SOURCE_LABELS = {
  "3p_bbb_scamtracker": "BBB Scam Tracker",
  "3p_chainabuse": "ChainAbuse",
  "3p_cryptolegal": "CryptoLegal",
  ScamHatersUnited: "Scam Haters United",
  user_submitted: "User Submitted",
  submitted: "User Submitted",
  scf_verified: "SCF Verified",
  scf_investigation: "SCF Investigation",
};

const DATA_FIELDS = [
  { field: "suspect_name", label: "Suspect Names", icon: "👤" },
  { field: "suspect_email", label: "Email Addresses", icon: "📧" },
  { field: "suspect_phone", label: "Phone Numbers", icon: "📱" },
  { field: "suspect_wallet", label: "Crypto Wallets", icon: "🪙" },
  { field: "suspect_username", label: "Usernames / Social Profiles", icon: "🌐" },
  { field: "suspect_website", label: "Websites / URLs", icon: "🔗" },
];

const FINANCIAL = new Set([
  "Zelle", "Cash App", "Venmo", "PayPal", "Bank / Wire Transfer", "Cryptocurrency",
  "Gift Card", "Western Union", "MoneyGram", "Apple Pay / Apple Cash",
]);

function sourceLabel(src) {
  return SOURCE_LABELS[src] || String(src || "Other").replace(/^3p_/, "").replace(/_/g, " ");
}

export function toLeaderboard({ days, payload, computedAt, stale }) {
  const p = payload || {};
  // Merge sources that share a label (submitted + user_submitted).
  const merged = new Map();
  for (const s of p.sources || []) {
    const label = sourceLabel(s.source);
    const row = merged.get(label) || { source: s.source, label, reports: 0, ...Object.fromEntries(DATA_FIELDS.map((f) => [f.field, 0])) };
    row.reports += s.reports || 0;
    for (const { field } of DATA_FIELDS) row[field] += s[field] || 0;
    merged.set(label, row);
  }
  const sources = [...merged.values()].sort((a, b) => b.reports - a.reports);
  const dataTypes = DATA_FIELDS.map(({ field, label, icon }) => ({
    key: field, label, icon, total: sources.reduce((n, s) => n + s[field], 0),
  })).filter((d) => d.total > 0);

  return {
    states: p.states || [],
    giftCardBrands: p.giftCardBrands || [],
    financialInstitutions: (p.paymentMethods || []).filter((m) => FINANCIAL.has(m.name)),
    dataTypes,
    sources,
    meta: {
      days,
      totalReports: p.totalReports || 0,
      totalAmountLost: p.totalAmountLost || 0,
      computedAt,
      stale,
      // kept for older clients
      totalCaseIntakes: p.totalReports || 0,
      totalGiftCardReports: 0,
    },
  };
}

export function toWallOfShame({ days, payload, computedAt, stale }) {
  const p = payload || {};
  return {
    brands: p.giftCardBrands || [],
    sellers: p.giftCardSellers || [],
    scamTypes: p.scamTypes || [],
    platforms: p.platforms || [],
    paymentMethods: p.paymentMethods || [],
    totalReports: p.totalReports || 0,
    totalAmountLost: p.totalAmountLost || 0,
    meta: { days, computedAt, stale },
  };
}

export const CACHE_HEADERS = { "cache-control": "public, s-maxage=600, stale-while-revalidate=3600" };
