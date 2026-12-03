import { createHash, timingSafeEqual } from "node:crypto";

const MAX_BODY_BYTES = 4096;
const UPLOAD_URL = /^https:\/\/agents\.socialcatfish\.com\/complaints\/evidence\/[A-Za-z0-9_-]{32}$/;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const hash = (value) => createHash("sha256").update(value).digest();

function json(body, status) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function boundedJson(request) {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    throw new RangeError("body limit");
  }
  if (!request.body) throw new SyntaxError("missing body");
  const reader = request.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError("body limit");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
}

function validPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const keys = Object.keys(body).sort().join(",");
  return keys === "caseNumber,email,evidenceUploadUrl" &&
    Object.values(body).every(value => typeof value === "string" && !/\s/.test(value)) &&
    typeof body.email === "string" && body.email.length <= 254 && EMAIL.test(body.email) &&
    typeof body.caseNumber === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(body.caseNumber) &&
    typeof body.evidenceUploadUrl === "string" && UPLOAD_URL.test(body.evidenceUploadUrl);
}

// Injection points keep tests offline; the production route uses only server env/fetch.
export function createFollowUpEmailHandler({
  env = process.env,
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = 8000,
} = {}) {
  return async function handleFollowUpEmail(request) {
    const token = env.PHONE_INTAKE_EMAIL_TOKEN;
    if (typeof token !== "string" || token.length < 32 || token.length > 256 || !env.BREVO_API_KEY) {
      return json({ error: "Follow-up email is not configured" }, 503);
    }
    const authorization = request.headers.get("authorization") || "";
    // Hash to fixed-length buffers so comparison never leaks the secret's length.
    if (authorization.length > 300 ||
      !timingSafeEqual(hash(authorization), hash(`Bearer ${token}`))) {
      return json({ error: "Unauthorized" }, 401);
    }
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ error: "Content-Type must be application/json" }, 415);
    }
    let body;
    try {
      body = await boundedJson(request);
    } catch (error) {
      return json({ error: error instanceof RangeError ? "Request too large" : "Invalid JSON body" },
        error instanceof RangeError ? 413 : 400);
    }
    if (!validPayload(body)) return json({ error: "Invalid follow-up details" }, 400);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "ScamComplaints", email: "noreply@scamcomplaints.org" },
          to: [{ email: body.email }],
          subject: `ScamComplaints evidence upload — ${body.caseNumber}`,
          // Plain text only, fixed content: no caller-controlled HTML or headers.
          textContent: [
            "You requested this follow-up during your ScamComplaints AI phone interview.",
            `Report reference: ${body.caseNumber}`,
            "",
            "Use your private secure upload link to add screenshots, receipts, messages, or transaction details:",
            body.evidenceUploadUrl,
            "",
            "Keep this link private. Never upload passwords, one-time codes, full card numbers, or wallet recovery phrases.",
            "Evidence by email and text messaging are not available yet. Please do not reply with evidence to this automated email.",
            "",
            "ScamComplaints is a reporting service, not emergency help, legal advice, or a money-recovery service. We cannot guarantee an investigation or recovery.",
            "If you are in immediate danger in the U.S., call 911.",
            "Privacy: https://scamcomplaints.org/privacy",
            "If you did not request this email, you can ignore it.",
          ].join("\n"),
        }),
      });
      if (response.status !== 201) return json({ error: "Email provider did not accept the request" }, 502);
      const result = await response.json();
      if (typeof result.messageId !== "string" || result.messageId.length > 512 ||
        !/^[\x21-\x7E]+$/.test(result.messageId)) {
        return json({ error: "Email provider returned an invalid acknowledgement" }, 502);
      }
      // Accepted by provider != delivered. Do not echo recipient or private upload token.
      return json({ ok: true, status: "accepted", messageId: result.messageId }, 202);
    } catch {
      return json({ error: controller.signal.aborted ? "Email provider timed out" : "Email provider unavailable" },
        controller.signal.aborted ? 504 : 502);
    } finally {
      clearTimeout(timer);
    }
  };
}
