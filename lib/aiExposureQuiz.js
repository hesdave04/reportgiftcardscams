// lib/aiExposureQuiz.js — "How exposed are you to AI?" quiz (route /ai-exposure-quiz).
//
// Questions, fixes, links, weights and score bands are copied verbatim from the
// original quiz (Viktor Space ai-exposure-quiz: src/lib/quizContent.ts and
// convex/scoring.ts). Videos quote questions 2, 3, 7, 8 and 10 word for word,
// and every fix link was checked: do not reword or relink here.
// Shared by the client page (display) and /api/ai-exposure-quiz (which
// recomputes the score from the raw answers; a client score is never trusted).

const FTC_VOICE_CLONE = {
  label: "FTC: AI voice-clone scams",
  href: "https://consumer.ftc.gov/consumer-alerts/2023/03/scammers-use-ai-enhance-their-family-emergency-schemes",
};

/** Wording of #2, #3, #7, #8 and #10 matches the video on purpose; keep it identical. */
export const QUESTIONS = [
  {
    id: 1,
    question: "Is your Instagram, Facebook or TikTok set to public?",
    fixTitle: "Lock your profiles",
    why: "Anyone (and any AI tool) can save every photo you post.",
    steps: [
      "Instagram: Settings > Account privacy > Private.",
      "Facebook: run Privacy Checkup, set posts and friends list to Friends.",
      "TikTok: Settings > Privacy > Private account.",
    ],
    links: [
      {
        label: "Facebook Privacy Checkup",
        href: "https://www.facebook.com/privacy/checkup",
      },
    ],
    statPhrase: "have a public Instagram, Facebook or TikTok",
  },
  {
    id: 2,
    question:
      "Do you use the same face photo on more than one site (Facebook, LinkedIn, dating apps, work site)?",
    fixTitle: "Break the photo chain",
    why: "One photo lets reverse image search connect all your accounts in seconds.",
    steps: [
      "Run a reverse image search on your own profile photo.",
      "Use a different photo on each site, especially dating apps.",
    ],
    links: [{ label: "Google Lens", href: "https://lens.google.com/" }],
    statPhrase: "use the same face photo on more than one site",
  },
  {
    id: 3,
    question:
      "Have you posted photos that show your house, street, car plate, or your kids' school?",
    fixTitle: "Hide where you live",
    why: "AI can guess a location from a street sign, a house or a school logo.",
    steps: [
      "Archive or crop those photos.",
      "Before posting, check the background for numbers, signs and logos.",
    ],
    links: [],
    statPhrase:
      "have posted photos that show their house, street, car plate or kids' school",
  },
  {
    id: 4,
    question: "Does your phone camera save location on your photos?",
    hint: "Not sure? That's common. Pick Not sure.",
    fixTitle: "Turn off photo location",
    why: "Many photos carry hidden GPS that shows exactly where they were taken.",
    steps: [
      "iPhone: Settings > Privacy & Security > Location Services > Camera > Never.",
      "Android: open Camera > Settings > turn off Location tags.",
      "When sharing on iPhone, tap Options and turn off Location.",
    ],
    links: [],
    statPhrase: "have a camera that saves location on photos",
  },
  {
    id: 5,
    question: "Is your full birthday (with the year) on any profile?",
    fixTitle: "Hide your birth year",
    why: "Birthday + name + city is enough to open accounts in your name.",
    steps: [
      "Remove the year (or the whole date) from Facebook, Instagram and any other profile.",
    ],
    links: [],
    statPhrase: "show their full birthday on a profile",
  },
  {
    id: 6,
    question: "Do you use the same username on most apps?",
    fixTitle: "Mix up your usernames",
    why: "A username search finds every account that uses it.",
    steps: [
      "Search your username in quotes on Google.",
      "Change it on the accounts you care about most.",
    ],
    links: [],
    statPhrase: "use the same username on most apps",
  },
  {
    id: 7,
    question: "Are there public videos of you talking (any app)?",
    fixTitle: "Protect your voice",
    why: 'AI can copy a voice from a short clip and call your family as "you".',
    steps: [
      "Set a family safe word today (#10 in the full fix list).",
      "Make old talking videos private if you don't need them public.",
    ],
    links: [FTC_VOICE_CLONE],
    statPhrase: "have public videos of themselves talking",
  },
  {
    id: 8,
    question:
      "If you Google your name and city, do your address or phone number show up?",
    fixTitle: "Get off people-search sites",
    why: "Data broker sites sell your address and phone to anyone.",
    steps: [
      'Ask Google to remove your address and phone with "Results about you".',
      "Find your listing on each people-search site and use its opt-out page.",
      "California: use the state's free DROP delete request.",
    ],
    links: [
      {
        label: "Google: Results about you",
        href: "https://myactivity.google.com/results-about-you",
      },
      { label: "California DROP (free)", href: "https://privacy.ca.gov/drop/" },
    ],
    statPhrase: "find their address or phone number on Google",
  },
  {
    id: 9,
    question: "Do you use the same password on two or more sites?",
    fixTitle: "Stop reusing passwords",
    why: "When one site gets hacked, criminals try that password everywhere.",
    steps: [
      "Check your email on Have I Been Pwned.",
      "Turn on your phone's free password manager (Apple Passwords or Google Password Manager).",
      "Turn on 2-step login for your email first.",
    ],
    links: [
      { label: "Have I Been Pwned", href: "https://haveibeenpwned.com/" },
      {
        label: "Google 2-step login",
        href: "https://myaccount.google.com/signinoptions/two-step-verification",
      },
    ],
    statPhrase: "reuse the same password on two or more sites",
  },
  {
    id: 10,
    question: "Does your family have a safe word for emergency calls?",
    fixTitle: "Set a family safe word",
    why: 'If "you" call crying and asking for money, the safe word proves it\'s really you.',
    steps: [
      "Pick a word that's not online anywhere.",
      "Tell family in person.",
      "Rule: no word, no money.",
    ],
    links: [FTC_VOICE_CLONE],
    statPhrase: "don't have a family safe word",
  },
];

export const TIERS = {
  hard_to_find: {
    name: "Hard to find",
    line: "Nice. A few small fixes and you're locked down.",
  },
  findable: {
    name: "Findable",
    line: "A stranger with AI could piece you together in an afternoon.",
  },
  easy_target: {
    name: "Easy target",
    line: "AI could find your face, home and family fast. Start with fix #1 below.",
  },
};


/** Weight and the answer that counts as exposed, per question (index 0-9). */
export const QUESTION_RULES = [
  { weight: 10, exposedAnswer: "yes" }, // 1 public profiles
  { weight: 12, exposedAnswer: "yes" }, // 2 same face photo
  { weight: 12, exposedAnswer: "yes" }, // 3 house / street / plate / school
  { weight: 8, exposedAnswer: "yes" }, // 4 photo location
  { weight: 8, exposedAnswer: "yes" }, // 5 full birthday
  { weight: 8, exposedAnswer: "yes" }, // 6 same username
  { weight: 10, exposedAnswer: "yes" }, // 7 public talking videos
  { weight: 12, exposedAnswer: "yes" }, // 8 address/phone on Google
  { weight: 10, exposedAnswer: "yes" }, // 9 password reuse
  { weight: 10, exposedAnswer: "no" }, // 10 family safe word (exposed = No)
];

export const QUESTION_COUNT = QUESTION_RULES.length;
export const ANSWER_VALUES = ["yes", "no", "unsure"];

/** Link sources used in bios/ads. Anything else is "direct". */
export const SOURCE_ALLOWLIST = ["ig", "tt", "yt", "fb", "other"];

export function normalizeSource(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  return SOURCE_ALLOWLIST.includes(value) ? value : "direct";
}

/** 1 when exposed, 0.5 when "Not sure", 0 otherwise. */
export function exposureFactor(index, answer) {
  if (answer === "unsure") return 0.5;
  return answer === QUESTION_RULES[index].exposedAnswer ? 1 : 0;
}

export function computeScore(answers) {
  let total = 0;
  answers.forEach((answer, index) => {
    total += QUESTION_RULES[index].weight * exposureFactor(index, answer);
  });
  return Math.round(total);
}

export function tierFor(score) {
  if (score <= 30) return "hard_to_find";
  if (score <= 60) return "findable";
  return "easy_target";
}

export function isValidAnswers(value) {
  return (
    Array.isArray(value) &&
    value.length === QUESTION_COUNT &&
    value.every((a) => ANSWER_VALUES.includes(a))
  );
}

/** Only the fixes that apply, most important (highest weight) first. */
export function fixesFor(answers) {
  return QUESTIONS.map((q, i) => ({ q, i, factor: exposureFactor(i, answers[i]) }))
    .filter(({ factor }) => factor > 0)
    .sort(
      (a, b) =>
        QUESTION_RULES[b.i].weight - QUESTION_RULES[a.i].weight ||
        b.factor - a.factor ||
        a.i - b.i
    )
    .map(({ q, i }) => ({ ...q, unsure: answers[i] === "unsure" }));
}

export const PRIVACY_LOCK_BASE = "https://socialcatfish.com/privacy-lock/";

/** Privacy Lock link, tagged so the visit lands in SCF's ref_source/ref_medium. */
export function privacyLockUrl(tier, src) {
  const params = new URLSearchParams({
    utm_source: "scamcomplaints.org",
    utm_medium: "referral",
    utm_campaign: "ai_exposure_quiz",
    utm_content: `${tier}_${normalizeSource(src)}`,
  });
  return `${PRIVACY_LOCK_BASE}?${params.toString()}`;
}

/**
 * Privacy Lock pitch per score band. Copy rules (privacy_lock_growth): no
 * "24/7"/"continuously"/"dark web", no broker or site counts, no removal
 * guarantee, alerts are email only.
 */
export const PRIVACY_LOCK_PITCH = {
  easy_target: {
    heading: "Your info is easy to piece together",
    body: "Your answers show a lot of you is out in the open. Privacy Lock from Social Catfish finds where your personal info shows up, sends removal requests, and emails you if it shows up again.",
  },
  findable: {
    heading: "A stranger could piece you together",
    body: "Some of your info is out there. Privacy Lock from Social Catfish finds where your personal info shows up, sends removal requests, and emails you if it shows up again.",
  },
  hard_to_find: {
    heading: "Stay hard to find",
    body: "You're in good shape. Privacy Lock from Social Catfish keeps watch on where your personal info shows up, sends removal requests, and emails you if it shows up again.",
  },
};
export const PRIVACY_LOCK_BUTTON = "Lock down my info with Privacy Lock";
