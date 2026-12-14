// Public contact settings only. Never put provider credentials in this config.
export function getPhoneIntakeConfig(env = process.env) {
  const rawPhone = (env.PHONE_INTAKE_NUMBER || "").trim();
  // This service owns a North American toll-free number; reject links/extensions.
  const phone = /^\+1(?:800|833|844|855|866|877|888)\d{7}$/.test(rawPhone)
    ? rawPhone
    : null;
  const rawEmail = (env.PHONE_INTAKE_EVIDENCE_EMAIL || "").trim();
  const email = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(rawEmail)
    ? rawEmail
    : null;
  // Fail closed until voice and the secure evidence-upload follow-up are verified.
  const enabled = env.PHONE_INTAKE_ENABLED === "true" &&
    env.PHONE_INTAKE_EVIDENCE_UPLOAD_READY === "true" && !!phone;
  return {
    enabled,
    phone: enabled ? phone : null,
    phoneDisplay: enabled
      ? `+1 ${phone.slice(2, 5)}-${phone.slice(5, 8)}-${phone.slice(8)}`
      : null,
    email: enabled && env.PHONE_INTAKE_EVIDENCE_EMAIL_READY === "true" ? email : null,
    smsReady: enabled && env.PHONE_INTAKE_SMS_READY === "true",
    recordingEnabled: enabled && env.PHONE_INTAKE_RECORDING_ENABLED === "true",
  };
}
