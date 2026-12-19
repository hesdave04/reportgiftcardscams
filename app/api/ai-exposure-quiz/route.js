import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import rateLimit from "@/utils/rate-limit";
import { computeScore, isValidAnswers, normalizeSource, tierFor } from "@/lib/aiExposureQuiz";

const limiter = rateLimit({ window: 60, limit: 20 });

/**
 * POST /api/ai-exposure-quiz  { answers: ["yes"|"no"|"unsure" x10], src? }
 *
 * Stores one completed quiz anonymously: answers, recomputed score, band and
 * link source only. No name, email or IP is stored (the IP is used only for
 * the in-memory rate limit).
 */
export async function POST(request) {
  const ip = (request.headers.get("x-forwarded-for") || "0.0.0.0").split(",")[0].trim();
  const { ok } = await limiter.check(`aiq:${ip}`);
  if (!ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isValidAnswers(body?.answers)) {
    return NextResponse.json({ error: "Expected 10 answers" }, { status: 400 });
  }
  const answers = body.answers;
  const score = computeScore(answers);
  const band = tierFor(score);
  const src = normalizeSource(typeof body.src === "string" ? body.src.slice(0, 32) : "");

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ score, band, stored: false });

  const { error } = await supabase
    .from("ai_exposure_quiz_responses")
    .insert({ answers, score, band, src });
  if (error) {
    console.error("ai-exposure-quiz insert failed", error.message);
    return NextResponse.json({ score, band, stored: false }, { status: 500 });
  }
  return NextResponse.json({ score, band, stored: true });
}
