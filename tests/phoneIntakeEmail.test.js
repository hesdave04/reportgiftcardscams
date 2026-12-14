import { describe, expect, test } from "bun:test";
import { createFollowUpEmailHandler } from "../lib/phoneIntakeEmail";

const TOKEN = "synthetic-test-only-token-0000000000000000";
const env = { PHONE_INTAKE_EMAIL_TOKEN: TOKEN, BREVO_API_KEY: "mock-provider-key" };
const payload = {
  email: "caller@example.org",
  caseNumber: "SC-20261201-ABC123",
  evidenceUploadUrl: "https://agents.socialcatfish.com/complaints/evidence/abcdefghijklmnop_0123456789ABCDE",
};
function request(body = payload, headers = {}) {
  return new Request("https://scamcomplaints.org/api/phone-intake/follow-up-email", {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
function setup(overrides = {}) {
  const calls = [];
  const handler = createFollowUpEmailHandler({
    env,
    fetchImpl: async (...args) => {
      calls.push(args);
      return Response.json({ messageId: "<mock-123@provider.example>" }, { status: 201 });
    },
    ...overrides,
  });
  return { calls, handler };
}
describe("authenticated phone-intake follow-up email", () => {
  test("is disabled without both server secrets and a sufficiently long dedicated token", async () => {
    for (const config of [{}, { ...env, PHONE_INTAKE_EMAIL_TOKEN: "short" }, { ...env, BREVO_API_KEY: "" }]) {
      const { handler, calls } = setup({ env: config });
      expect((await handler(request())).status).toBe(503);
      expect(calls).toHaveLength(0);
    }
  });

  test("rejects missing, malformed, wrong and oversized bearer tokens before provider calls", async () => {
    for (const authorization of ["", TOKEN, `Basic ${TOKEN}`, `Bearer ${TOKEN}x`, "x".repeat(500)]) {
      const { handler, calls } = setup();
      expect((await handler(request(payload, { authorization }))).status).toBe(401);
      expect(calls).toHaveLength(0);
    }
  });

  test("enforces content type and byte limit even without Content-Length", async () => {
    const { handler, calls } = setup();
    expect((await handler(request(payload, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await handler(request("a".repeat(4097)))).status).toBe(413);
    expect((await handler(request(payload, { "content-length": "5000" }))).status).toBe(413);
    expect((await handler(request(payload, { "content-length": "invalid" }))).status).toBe(413);
    expect((await handler(request("{"))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  test("strictly rejects injection, extra fields, bad recipient/reference, and URL escapes", async () => {
    const bad = [
      null, [], {}, { ...payload, htmlContent: "<script>bad</script>" },
      { ...payload, email: "a@example.org\r\nBcc: x@example.org" },
      { ...payload, email: "a@example.org\n" },
      { ...payload, email: "A Person <a@example.org>" },
      { ...payload, email: "a@example.org,b@example.org" },
      { ...payload, email: "x".repeat(255) + "@example.org" },
      { ...payload, caseNumber: "<img src=x>" },
      { ...payload, caseNumber: "SC-123\nInjected" },
      { ...payload, caseNumber: "SC-123\n" },
      { ...payload, caseNumber: "x".repeat(65) },
      ...[
        "http://agents.socialcatfish.com/complaints/evidence/abcdefghijklmnop",
        "https://agents.socialcatfish.com.evil.org/complaints/evidence/abcdefghijklmnop",
        "https://agents.socialcatfish.com@evil.org/complaints/evidence/abcdefghijklmnop",
        "https://agents.socialcatfish.com/complaints/evidence/short",
        payload.evidenceUploadUrl + "?redirect=https://evil.org",
        payload.evidenceUploadUrl + "#fragment",
        payload.evidenceUploadUrl + "\n",
        "https://agents.socialcatfish.com/complaints/evidence/../abcdefghijklmnop",
        "https://agents.socialcatfish.com/complaints/evidence/%61bcdefghijklmnop",
      ].map(evidenceUploadUrl => ({ ...payload, evidenceUploadUrl })),
    ];
    for (const body of bad) {
      const { handler, calls } = setup();
      expect((await handler(request(body))).status).toBe(400);
      expect(calls).toHaveLength(0);
    }
  });

  test("sends only fixed text from approved sender; returns accepted, not delivered", async () => {
    const { handler, calls } = setup();
    const response = await handler(request());
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true, status: "accepted", messageId: "<mock-123@provider.example>" });
    expect(calls).toHaveLength(1);
    const [url, options] = calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(options.redirect).toBe("error");
    const sent = JSON.parse(options.body);
    expect(sent.sender.email).toBe("noreply@scamcomplaints.org");
    expect(sent.to).toEqual([{ email: payload.email }]);
    expect(sent.textContent).toContain(payload.caseNumber);
    expect(sent.textContent).toContain(payload.evidenceUploadUrl);
    expect(sent.textContent).toContain("You requested this follow-up");
    expect(sent).not.toHaveProperty("replyTo");
    expect(sent).not.toHaveProperty("htmlContent");
    expect(sent).not.toHaveProperty("headers");
  });

  test("sanitizes provider rejection, exception and malformed acknowledgement", async () => {
    for (const fetchImpl of [
      async () => Response.json({ secret: "do not expose" }, { status: 400 }),
      async () => { throw new Error("private token secret"); },
      async () => Response.json({}, { status: 201 }),
      async () => Response.json({ messageId: "bad\nheader" }, { status: 201 }),
      async () => new Response("not json", { status: 201 }),
    ]) {
      const { handler } = setup({ fetchImpl });
      const response = await handler(request());
      expect(response.status).toBe(502);
      const result = await response.text();
      expect(result).not.toContain("secret");
      expect(result).not.toContain(payload.email);
      expect(result).not.toContain(payload.evidenceUploadUrl);
    }
  });

  test("aborts an unresponsive provider and returns safe timeout status", async () => {
    const { handler } = setup({
      timeoutMs: 5,
      fetchImpl: (_, { signal }) => new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      }),
    });
    const response = await handler(request());
    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({ error: "Email provider timed out" });
  });
});
