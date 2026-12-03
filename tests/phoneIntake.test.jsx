import React from "react";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { getPhoneIntakeConfig } from "../lib/phoneIntake";
import PhoneReportCTA from "../app/components/PhoneReportCTA";

const settings = {
  PHONE_INTAKE_ENABLED: "true",
  PHONE_INTAKE_NUMBER: "+18336000702",
  PHONE_INTAKE_EVIDENCE_UPLOAD_READY: "true",
  PHONE_INTAKE_EVIDENCE_EMAIL: "evidence@example.org",
};
const render = (env = {}) =>
  renderToStaticMarkup(<PhoneReportCTA config={getPhoneIntakeConfig(env)} />);

describe("phone intake launch configuration", () => {
  test("disables this feature branch's automatic Vercel deployment without changing main", () => {
    const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
    expect(config.git.deploymentEnabled["feat/phone-report-cta"]).toBe(false);
    expect(config.git.deploymentEnabled).not.toHaveProperty("main");
  });

  test("defaults to prelaunch without broken contact links", () => {
    const html = render();
    expect(html).toContain("coming soon");
    expect(html).toContain('href="/case-builder"');
    for (const protocol of ["tel:", "sms:", "mailto:"]) expect(html).not.toContain(protocol);
  });

  test("requires explicit enablement, a toll-free number and verified secure upload follow-up", () => {
    for (const overrides of [
      { PHONE_INTAKE_ENABLED: "" },
      { PHONE_INTAKE_ENABLED: "false" },
      { PHONE_INTAKE_ENABLED: "TRUE" },
      { PHONE_INTAKE_NUMBER: "" },
      { PHONE_INTAKE_NUMBER: "+12125550100" },
      { PHONE_INTAKE_NUMBER: "javascript:alert(1)" },
      { PHONE_INTAKE_NUMBER: "+18336000702;123" },
      { PHONE_INTAKE_EVIDENCE_UPLOAD_READY: "" },
      { PHONE_INTAKE_EVIDENCE_UPLOAD_READY: "false" },
    ]) {
      const config = getPhoneIntakeConfig({ ...settings, ...overrides });
      expect(config.enabled).toBe(false);
      expect(config.phone).toBeNull();
      expect(config.email).toBeNull();
      expect(config.smsReady).toBe(false);
    }
  });

  test("enabled voice has readable number, secure upload instructions and SMS-pending notice", () => {
    const html = render(settings);
    expect(html).toContain('href="tel:+18336000702"');
    expect(html).toContain("Call +1 833-600-0702");
    expect(html).toContain("secure upload link provided for your report");
    expect(html).toContain("Evidence by email is not available yet");
    expect(html).not.toContain("mailto:");
    expect(html).toContain("toll-free verification is pending");
    expect(html).not.toContain("sms:");
  });

  test("email is optional and requires explicit readiness plus a safe mailbox", () => {
    const activeEmail = { ...settings, PHONE_INTAKE_EVIDENCE_EMAIL_READY: "true" };
    expect(render(activeEmail)).toContain('href="mailto:evidence@example.org?subject=Scam%20report%20evidence"');
    for (const email of ["", "x@example.org?bcc=other@example.org", "x@example.org\r\nBcc: other@example.org"]) {
      const config = getPhoneIntakeConfig({ ...activeEmail, PHONE_INTAKE_EVIDENCE_EMAIL: email });
      expect(config.enabled).toBe(true);
      expect(config.email).toBeNull();
      expect(render({ ...activeEmail, PHONE_INTAKE_EVIDENCE_EMAIL: email })).not.toContain("mailto:");
    }
  });

  test("only explicit SMS readiness enables texting; disabling voice disables SMS too", () => {
    expect(render({ ...settings, PHONE_INTAKE_SMS_READY: "true" })).toContain('href="sms:+18336000702"');
    for (const flag of ["false", "1", "TRUE", ""]) {
      expect(render({ ...settings, PHONE_INTAKE_SMS_READY: flag })).not.toContain("sms:");
    }
    expect(render({ PHONE_INTAKE_SMS_READY: "true" })).not.toContain("sms:");
  });

  test("discloses AI, privacy, limits, emergency advice, and sensitive-evidence safety", () => {
    const html = render(settings);
    for (const text of ["AI assistant, not a person", "With your consent", "is transcribed and saved with your report", 'href="/privacy"', "not emergency help",
      "call 911", "cannot guarantee", "wallet recovery phrases", "report reference if one was provided"]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("report has been saved");
  });

  test("normal calls disclose transcription without audio; audio notice requires explicit config", () => {
    expect(render(settings)).toContain("Audio is not recorded");
    expect(render(settings)).not.toContain("Calls are also audio-recorded");
    const html = render({ ...settings, PHONE_INTAKE_RECORDING_ENABLED: "true" });
    expect(html).toContain("Calls are also audio-recorded only with your consent");
    expect(html).not.toContain("Audio is not recorded");
    expect(html).toContain("decline");
  });
});
