import AiExposureQuiz from "./AiExposureQuiz";

const TITLE = "How Exposed Are You to AI? Free 10-Question Quiz — ScamComplaints";
const DESCRIPTION =
  "10 quick taps. Get your AI exposure score from 0 to 100 and the free fixes that apply to you, most important first. Anonymous: no name or email.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/ai-exposure-quiz" },
  openGraph: {
    title: "How exposed are you to AI? Take the free 10-question quiz",
    description: DESCRIPTION,
    url: "/ai-exposure-quiz",
    siteName: "ScamComplaints",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "How exposed are you to AI? Take the free 10-question quiz",
    description: DESCRIPTION,
  },
};

export default function AiExposureQuizPage() {
  return <AiExposureQuiz />;
}
