// app/api/stats/wall-of-shame/route.js
// Reads pre-aggregated stats (see lib/siteStats.js). A failure returns 503, never an empty 200.
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { loadSiteStats, toWallOfShame, CACHE_HEADERS } from "@/lib/siteStats";

export const dynamic = "force-dynamic";
// Next 14 otherwise freezes database reads in its data cache.
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

export async function GET(request) {
  const supa = getSupabaseAdmin();
  if (!supa) {
    return NextResponse.json({ error: "Supabase admin client not configured (check env vars)." }, { status: 500 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const stats = await loadSiteStats(supa, searchParams.get("days"), 180);
    return NextResponse.json(toWallOfShame(stats), { headers: CACHE_HEADERS });
  } catch (err) {
    console.error("Wall of shame API error:", err);
    return NextResponse.json({ error: "Wall of Shame data is temporarily unavailable." }, { status: 503 });
  }
}
