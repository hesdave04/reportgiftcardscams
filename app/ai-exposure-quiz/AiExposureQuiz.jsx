"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PRIVACY_LOCK_BUTTON,
  PRIVACY_LOCK_PITCH,
  QUESTIONS,
  TIERS,
  computeScore,
  fixesFor,
  normalizeSource,
  privacyLockUrl,
  tierFor,
} from "@/lib/aiExposureQuiz";

const TOTAL = QUESTIONS.length;
const OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Not sure" },
];
const PROGRESS_KEY = "scc:aiq:progress";
const SUBMITTED_PREFIX = "scc:aiq:submitted:";
const ADVANCE_MS = 260;

const TIER_STYLE = {
  hard_to_find: { ink: "text-emerald-700", stroke: "#10b981" },
  findable: { ink: "text-amber-600", stroke: "#f59e0b" },
  easy_target: { ink: "text-red-600", stroke: "#dc2626" },
};

function safe(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function newAttemptId() {
  return safe(
    () => crypto.randomUUID(),
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

function track(event, params) {
  try {
    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      window.gtag("event", event, params);
    }
  } catch {
    /* analytics must never break the quiz */
  }
}

function microcopy(index) {
  const left = TOTAL - index;
  if (left === 1) return "Last one! Your score is next.";
  if (left === 2) return "2 left, your score is almost ready";
  if (left === 3) return "3 left. You're doing great.";
  if (index === 4) return "Halfway there.";
  return "";
}

/* ---------------------------------------------------------------- question */

function QuestionScreen({ index, selected, onAnswer, onBack }) {
  const q = QUESTIONS[index];
  const headingRef = useRef(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    if (index > 0) window.scrollTo({ top: 0 });
  }, [index]);
  const note = microcopy(index);

  return (
    <section className="mx-auto w-full max-w-xl px-4 pb-10 pt-4 sm:pt-10">
      {index === 0 ? (
        <div className="mb-5">
          <p className="text-sm font-semibold uppercase tracking-wide text-red-600">
            Free 2-minute check
          </p>
          <p className="mt-1 text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl">
            How exposed are you to AI?
          </p>
          <p className="mt-1.5 text-base text-slate-600">
            10 quick taps. Free fixes at the end. Anonymous: we never ask your name or email.
          </p>
        </div>
      ) : null}

      <div className="flex min-h-[44px] items-center justify-between">
        {index > 0 ? (
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-base font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <span aria-hidden="true">←</span> Back
          </button>
        ) : (
          <span />
        )}
        <p className="text-base font-semibold tabular-nums text-slate-700" aria-live="polite">
          Question {index + 1} of {TOTAL}
        </p>
      </div>
      <div
        className="mt-2 h-3 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Quiz progress"
        aria-valuemin={0}
        aria-valuemax={TOTAL}
        aria-valuenow={index + 1}
      >
        <div
          className="h-full rounded-full bg-red-600 transition-[width] duration-300 ease-out"
          style={{ width: `${((index + 1) / TOTAL) * 100}%` }}
        />
      </div>
      <p className="mt-2 min-h-[1.5rem] text-sm font-semibold text-red-600" data-testid="microcopy">
        {note}
      </p>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-4 text-[1.65rem] font-bold leading-snug text-slate-900 outline-none sm:text-3xl"
        data-testid="question"
      >
        {q.question}
      </h1>
      {q.hint ? <p className="mt-2 text-base text-slate-500">{q.hint}</p> : null}

      <div className="mt-6 grid gap-3" role="group" aria-label="Your answer">
        {OPTIONS.map((option) => {
          const isSelected = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onAnswer(option.value)}
              className={`min-h-[64px] w-full rounded-2xl border-2 px-5 text-left text-xl font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-red-200 ${
                isSelected
                  ? "border-red-600 bg-red-600 text-white"
                  : "border-slate-200 bg-white text-slate-900 shadow-sm hover:border-slate-400"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="mt-6 flex items-center gap-2 text-sm text-slate-500">
        <span aria-hidden="true">🔒</span> No sign-up. Your answers stay anonymous.
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------- results */

const R = 100;
const ARC_LEN = Math.PI * R;

function Gauge({ score, tier }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf;
    const start = performance.now();
    const dur = 1100;
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(score * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  const style = TIER_STYLE[tier];
  return (
    <div className="relative mx-auto w-full max-w-[17rem]">
      <svg viewBox="0 0 240 132" className="w-full" aria-hidden="true">
        <defs>
          <linearGradient id="aiq-band" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <path d="M 20 120 A 100 100 0 0 1 220 120" fill="none" stroke="#e2e8f0" strokeWidth="20" strokeLinecap="round" />
        <path
          d="M 20 120 A 100 100 0 0 1 220 120"
          fill="none"
          stroke="url(#aiq-band)"
          strokeWidth="20"
          strokeLinecap="round"
          strokeDasharray={ARC_LEN}
          strokeDashoffset={ARC_LEN * (1 - shown / 100)}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span
          className={`text-6xl font-extrabold leading-none tabular-nums ${style.ink}`}
          data-testid="score"
          data-score={score}
        >
          <span aria-hidden="true">{shown}</span>
          <span className="sr-only">{score}</span>
        </span>
      </div>
    </div>
  );
}

function PrivacyLockCta({ tier, src, position }) {
  const pitch = PRIVACY_LOCK_PITCH[tier];
  const href = privacyLockUrl(tier, src);
  return (
    <section
      className="rounded-2xl bg-slate-900 p-5 text-white shadow-card sm:p-7"
      aria-label="Privacy Lock"
      data-testid={`cta-${position}`}
    >
      <p className="inline-flex items-center gap-1.5 rounded-full bg-red-600/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-red-300">
        <span aria-hidden="true">🔒</span> Protect yourself next
      </p>
      <h2 className="mt-3 text-xl font-bold leading-snug sm:text-2xl">{pitch.heading}</h2>
      <p className="mt-2 text-base leading-relaxed text-slate-300">{pitch.body}</p>
      <a
        href={href}
        onClick={() => track("ai_quiz_cta_click", { cta_position: position, band: tier, src })}
        className="mt-5 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-center text-lg font-bold text-white shadow-lg transition-colors hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-400"
      >
        {PRIVACY_LOCK_BUTTON} <span aria-hidden="true">→</span>
      </a>
      <p className="mt-3 text-center text-xs text-slate-400">
        Optional paid service from Social Catfish, which runs ScamComplaints.org. Every fix
        {position === "top" ? " below" : " above"} is free.
      </p>
    </section>
  );
}

function FixCard({ fix, rank }) {
  return (
    <li className="card p-5" data-testid="fix-card">
      <div className="flex items-baseline gap-3">
        <span className="min-w-[1.5rem] shrink-0 text-xl font-extrabold tabular-nums text-red-600">
          {rank}
        </span>
        <h3 className="text-xl font-bold leading-snug text-slate-900">{fix.fixTitle}</h3>
      </div>
      <div className="pl-9">
        {fix.unsure ? (
          <p className="mt-1 text-sm font-medium text-slate-500">
            You said Not sure, so it&apos;s worth checking.
          </p>
        ) : null}
        <p className="mt-2 text-base leading-relaxed text-slate-700">{fix.why}</p>
        <ol className="mt-3 space-y-2">
          {fix.steps.map((step, i) => (
            <li key={step} className="flex gap-2.5 text-base leading-snug text-slate-800">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold tabular-nums">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        {fix.links.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {fix.links.map((link) => (
              <a
                key={link.href + link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-200"
              >
                {link.label} <span aria-hidden="true">↗</span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function Results({ answers, src, onRetake }) {
  const score = computeScore(answers);
  const tier = tierFor(score);
  const fixes = useMemo(() => fixesFor(answers), [answers]);
  const [copied, setCopied] = useState(false);
  const headingRef = useRef(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const share = async () => {
    const url = `${window.location.origin}/ai-exposure-quiz`;
    const data = {
      title: "How exposed are you to AI?",
      text: "I took this free 10-question quiz. How exposed are you to AI?",
      url,
    };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link to share", url);
    }
  };

  return (
    <section className="mx-auto w-full max-w-xl px-4 pb-14 pt-5 sm:pt-10" data-testid="results">
      <div className="card px-5 pb-6 pt-6 text-center">
        <h1 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-slate-500 outline-none">
          Your AI exposure score
        </h1>
        <div className="mt-3">
          <Gauge score={score} tier={tier} />
        </div>
        <p className="mt-1 text-sm text-slate-500">out of 100</p>
        <p className={`mt-3 text-3xl font-extrabold ${TIER_STYLE[tier].ink}`} data-testid="tier">
          {TIERS[tier].name}
        </p>
        <p className="mx-auto mt-2 max-w-md text-lg leading-snug text-slate-700">{TIERS[tier].line}</p>
      </div>

      <div className="mt-5">
        <PrivacyLockCta tier={tier} src={src} position="top" />
      </div>

      {fixes.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-2xl font-extrabold leading-tight text-slate-900">
            Your fixes, most important first
          </h2>
          <p className="mt-1 text-base text-slate-500">
            {fixes.length === 1 ? "1 fix" : `${fixes.length} fixes`}, all free. Most take a few minutes.
          </p>
          <ol className="mt-4 grid gap-4" data-testid="fix-list">
            {fixes.map((fix, i) => (
              <FixCard key={fix.id} fix={fix} rank={i + 1} />
            ))}
          </ol>
        </section>
      ) : (
        <section className="card mt-10 p-5">
          <h2 className="text-xl font-bold text-slate-900">No fixes needed right now</h2>
          <p className="mt-2 text-base text-slate-700">
            You answered safely on all 10. Share the quiz with family so they can check too.
          </p>
        </section>
      )}

      <div className="mt-8">
        <PrivacyLockCta tier={tier} src={src} position="bottom" />
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={share}
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-white px-5 text-base font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50"
        >
          {copied ? "Link copied" : "Share the quiz"}
        </button>
        <button
          type="button"
          onClick={onRetake}
          className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-white px-5 text-base font-semibold text-slate-900 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50"
        >
          Retake the quiz
        </button>
      </div>
      <p className="mt-6 text-center text-xs text-slate-400">
        Anonymous: we save only your answers and score, never your name, email or IP address.
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------- main */

function freshProgress() {
  return { attemptId: newAttemptId(), answers: Array(TOTAL).fill(null), index: 0, screen: "question" };
}

export default function AiExposureQuiz() {
  const [progress, setProgress] = useState(null);
  const [src, setSrc] = useState("direct");
  const [calculating, setCalculating] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    setSrc(normalizeSource(new URLSearchParams(window.location.search).get("src")));
    const saved = safe(() => JSON.parse(sessionStorage.getItem(PROGRESS_KEY) || "null"), null);
    if (saved && Array.isArray(saved.answers) && saved.answers.length === TOTAL) {
      setProgress(saved);
    } else {
      setProgress(freshProgress());
    }
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (progress) safe(() => sessionStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)), undefined);
  }, [progress]);

  const submit = useCallback(
    (p) => {
      const key = SUBMITTED_PREFIX + p.attemptId;
      if (safe(() => localStorage.getItem(key) === "1", false)) return;
      safe(() => localStorage.setItem(key, "1"), undefined);
      const score = computeScore(p.answers);
      track("ai_quiz_complete", { score, band: tierFor(score), src });
      fetch("/api/ai-exposure-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: p.answers, src }),
        keepalive: true,
      }).catch(() => {});
    },
    [src]
  );

  const onAnswer = (value) => {
    if (!progress || timer.current) return;
    const answers = [...progress.answers];
    answers[progress.index] = value;
    if (progress.index === 0 && !progress.answers.some(Boolean)) track("ai_quiz_start", { src });
    const updated = { ...progress, answers };
    setProgress(updated);
    timer.current = setTimeout(() => {
      timer.current = null;
      if (updated.index < TOTAL - 1) {
        setProgress({ ...updated, index: updated.index + 1 });
      } else {
        setCalculating(true);
        submit(updated);
        timer.current = setTimeout(() => {
          timer.current = null;
          setCalculating(false);
          setProgress({ ...updated, screen: "results" });
        }, 700);
      }
    }, ADVANCE_MS);
  };

  const onBack = () => {
    if (!progress || timer.current || progress.index === 0) return;
    setProgress({ ...progress, index: progress.index - 1 });
  };

  const onRetake = () => {
    setProgress(freshProgress());
    window.scrollTo({ top: 0 });
  };

  if (!progress) {
    return <div className="min-h-[70vh]" aria-busy="true" />;
  }

  if (calculating) {
    return (
      <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center" aria-live="polite">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-200 border-t-red-600" />
        <p className="mt-4 text-lg font-semibold text-slate-800">Calculating your score…</p>
      </section>
    );
  }

  if (progress.screen === "results" && progress.answers.every(Boolean)) {
    return <Results answers={progress.answers} src={src} onRetake={onRetake} />;
  }

  return (
    <div className="min-h-[80vh]">
      <QuestionScreen
        index={progress.index}
        selected={progress.answers[progress.index]}
        onAnswer={onAnswer}
        onBack={onBack}
      />
    </div>
  );
}
