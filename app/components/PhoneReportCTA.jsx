import React from "react";
import { getPhoneIntakeConfig } from "../../lib/phoneIntake";

// Server component: deployment settings never need to enter the client bundle.
export default function PhoneReportCTA({ config = getPhoneIntakeConfig() }) {
  const linkClass =
    "font-semibold text-red-700 underline underline-offset-4 hover:text-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600";

  return (
    <section id="report-by-phone" aria-labelledby="phone-report-title" className="card scroll-mt-6 p-6 sm:p-8">
      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div>
          <p className="text-sm font-semibold text-slate-600">Another way to report</p>
          <h2 id="phone-report-title" className="mt-2 text-2xl font-bold text-slate-900">
            Prefer to talk it through?
          </h2>
          <p className="mt-3 leading-relaxed text-slate-600">
            {config.enabled
              ? "Call our AI interview agent to describe the scam in your own words. It will guide you through what happened and the details you have."
              : "AI phone interviews are coming soon. You can report any type of scam with our online report builder now."}
          </p>
          {config.enabled ? (
            <a
              href={`tel:${config.phone}`}
              aria-label={`Call ${config.phoneDisplay} to report a scam to our AI agent`}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-red-600 px-5 py-3 text-lg font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600 sm:w-auto"
            >
              Call {config.phoneDisplay}
            </a>
          ) : (
            <a href="/case-builder" className={`mt-5 inline-block ${linkClass}`}>
              Start an online report
            </a>
          )}
          {config.enabled && (
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              This is an AI assistant, not a person. With your consent, the interview
              is transcribed and saved with your report.
              {config.recordingEnabled
                ? " Calls are also audio-recorded only with your consent. You can decline and use the online form instead."
                : " Audio is not recorded. You can use the online form instead."}
            </p>
          )}
        </div>
        <div className="border-t border-slate-200 pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <h3 className="text-base font-bold text-slate-900">
            {config.enabled ? "Send evidence after your interview" : "Keep your evidence handy"}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Keep screenshots, receipts, messages, and transaction details.
            {config.enabled && " Include your report reference if one was provided, so your evidence can be matched to your interview."}
          </p>
          {config.enabled && (
            <>
              <p className="mt-3 break-words text-sm leading-relaxed text-slate-600">
                Use the secure upload link provided for your report to send screenshots,
                receipts, and other evidence. If you have not received a link, keep your
                files and follow the instructions given during your interview.
              </p>
              {config.email ? (
                <p className="mt-3 break-words text-sm leading-relaxed text-slate-600">
                  You can also email evidence to{" "}
                  <a href={`mailto:${config.email}?subject=Scam%20report%20evidence`} className={linkClass}>
                    {config.email}
                  </a>.
                  {" "}Attach your files in your email app.
                </p>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Evidence by email is not available yet.
                </p>
              )}
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {config.smsReady ? (
                  <>
                    <a href={`sms:${config.phone}`} className={linkClass}>Text {config.phoneDisplay}</a>
                    {" "}for evidence-sharing instructions. Message and data rates may apply.
                  </>
                ) : (
                  "Text messaging is not available yet while toll-free verification is pending."
                )}
              </p>
            </>
          )}
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Never send passwords, one-time codes, full card numbers, or wallet recovery phrases.
          </p>
        </div>
      </div>
      <p className="mt-6 border-t border-slate-200 pt-4 text-sm leading-relaxed text-slate-600">
        This is a reporting service, not emergency help, legal advice, or a money-recovery service.
        We cannot guarantee an investigation or recovery. If you are in immediate danger in the U.S., call 911.
        {" "}<a href="/privacy" className={linkClass}>Read our privacy policy</a>.
      </p>
    </section>
  );
}
