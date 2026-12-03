export const dynamic = "force-dynamic";

import PhoneReportCTA from "@/app/components/PhoneReportCTA";
import CaseBuilder from "@/app/components/CaseBuilder";

export const metadata = {
  title: "Submit a Scam Report",
  description: "Step-by-step scam reporting flow",
  alternates: { canonical: "/case-builder" },
};

export default function CaseBuilderPage() {
  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pt-8">
        <PhoneReportCTA />
      </div>
      <CaseBuilder />
    </>
  );
}
