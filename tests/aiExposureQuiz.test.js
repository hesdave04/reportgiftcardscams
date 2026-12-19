import { describe, expect, test } from "bun:test";
import {
  QUESTIONS,
  computeScore,
  fixesFor,
  isValidAnswers,
  normalizeSource,
  privacyLockUrl,
  tierFor,
  PRIVACY_LOCK_PITCH,
} from "../lib/aiExposureQuiz.js";

describe("ai exposure quiz", () => {
  test("keeps the 10 questions; video-quoted wording unchanged", () => {
    expect(QUESTIONS).toHaveLength(10);
    expect(QUESTIONS[1].question).toBe(
      "Do you use the same face photo on more than one site (Facebook, LinkedIn, dating apps, work site)?"
    );
    expect(QUESTIONS[2].question).toBe(
      "Have you posted photos that show your house, street, car plate, or your kids' school?"
    );
    expect(QUESTIONS[6].question).toBe("Are there public videos of you talking (any app)?");
    expect(QUESTIONS[7].question).toBe(
      "If you Google your name and city, do your address or phone number show up?"
    );
    expect(QUESTIONS[9].question).toBe("Does your family have a safe word for emergency calls?");
  });

  test("scores 0-100 with Not sure as half", () => {
    const safe = ["no", "no", "no", "no", "no", "no", "no", "no", "no", "yes"];
    expect(computeScore(safe)).toBe(0);
    const worst = ["yes", "yes", "yes", "yes", "yes", "yes", "yes", "yes", "yes", "no"];
    expect(computeScore(worst)).toBe(100);
    expect(computeScore(Array(10).fill("unsure"))).toBe(50);
    expect(tierFor(30)).toBe("hard_to_find");
    expect(tierFor(31)).toBe("findable");
    expect(tierFor(60)).toBe("findable");
    expect(tierFor(61)).toBe("easy_target");
  });

  test("lists only the fixes that apply, most important first", () => {
    const answers = ["yes", "no", "no", "no", "no", "no", "no", "yes", "no", "no"];
    expect(fixesFor(answers).map((f) => f.id)).toEqual([8, 1, 10]);
  });

  test("validates answers and sources", () => {
    expect(isValidAnswers(Array(10).fill("yes"))).toBe(true);
    expect(isValidAnswers(Array(9).fill("yes"))).toBe(false);
    expect(isValidAnswers([...Array(9).fill("yes"), "maybe"])).toBe(false);
    expect(normalizeSource("IG")).toBe("ig");
    expect(normalizeSource("tt")).toBe("tt");
    expect(normalizeSource("evil<script>")).toBe("direct");
    expect(normalizeSource(null)).toBe("direct");
  });

  test("Privacy Lock link carries campaign UTMs with band and src", () => {
    const url = new URL(privacyLockUrl("easy_target", "ig"));
    expect(url.origin + url.pathname).toBe("https://socialcatfish.com/privacy-lock/");
    expect(url.searchParams.get("utm_source")).toBe("scamcomplaints.org");
    expect(url.searchParams.get("utm_medium")).toBe("referral");
    expect(url.searchParams.get("utm_campaign")).toBe("ai_exposure_quiz");
    expect(url.searchParams.get("utm_content")).toBe("easy_target_ig");
    expect(new URL(privacyLockUrl("findable")).searchParams.get("utm_content")).toBe("findable_direct");
  });

  test("Privacy Lock copy follows the copy rules", () => {
    const text = JSON.stringify(PRIVACY_LOCK_PITCH).toLowerCase();
    for (const banned of ["24/7", "continuous", "dark web", "brokers", "guarantee", "app alert"]) {
      expect(text.includes(banned)).toBe(false);
    }
  });
});
