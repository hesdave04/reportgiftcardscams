# AI phone-report CTA

The homepage and report-builder entry show a shared server-rendered CTA.
It reuses the site's slate/red palette, `card` primitive, rounded action buttons,
and responsive content grid. Existing online reporting remains available.

## Deployment configuration (public contact values, not secrets)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PHONE_INTAKE_ENABLED` | false | Exact string `true` only after end-to-end voice and evidence-upload checks |
| `PHONE_INTAKE_NUMBER` | unset | E.164 North American toll-free number; assigned number is `+18336000702` |
| `PHONE_INTAKE_EVIDENCE_UPLOAD_READY` | false | Exact string `true` after secure tokenized upload follow-up is verified |
| `PHONE_INTAKE_EVIDENCE_EMAIL` | unset | Approved, monitored evidence inbox; do not use the general contact address without approval |
| `PHONE_INTAKE_EVIDENCE_EMAIL_READY` | false | Exact string `true` only once a dedicated mailbox/MX and inbound adapter are active |
| `PHONE_INTAKE_SMS_READY` | false | Exact string `true` only after toll-free verification and inbound texting checks |
| `PHONE_INTAKE_RECORDING_ENABLED` | false | Leave false for normal transcript-only calls; exact string `true` only if audio recording is separately enabled |

No contacts are published until enabled with a valid number and verified secure
upload follow-up. Missing/invalid settings show “coming soon” and the online
report link, never an empty `tel:` link or a fabricated inbox. SMS remains hidden
unless explicitly ready. Secure upload is the launch evidence path; the component
never exposes a reusable upload URL because links must be private and report-specific.
Email stays unavailable until a dedicated approved inbox is both configured and
explicitly marked ready. Do not use David/Kimio inboxes. These variables are read
on the server; both entry pages are dynamic.

The branch includes a Vercel `git.deploymentEnabled` guard disabling automatic
deployments for `feat/phone-report-cta` only, honoring the no-deploy instruction.
It does not disable main-branch deployments or change live Vercel settings.

## Activation checklist — separate approval required

This change does not provision telephony, save reports, change Supabase, merge,
or deploy anything. It includes a server-authenticated follow-up email route,
disabled without its dedicated token and the existing Brevo server key.

1. Confirm the assigned phone number and secure-upload follow-up with the owner.
2. Call the actual voice service. Confirm AI disclosure, interview flow, failure
   handling, and consent before transcription/storage. Normal inbound calls save
   a written transcript, not an audio recording. The active CTA always discloses
   consented transcription; it explicitly says audio is not recorded by default.
   Align the optional audio-recording flag with actual
   provider behavior and the approved privacy policy. Website copy is not a
   substitute for in-call disclosure/consent.
3. Confirm successful completion persists the interview before the agent claims
   it is saved. If a reference is available, give it to the caller. This CTA does
   not claim a reference always exists or promise a report was saved.
4. Complete a synthetic secure-upload follow-up, verifying private tokenized
   access, expiration, receipt and report matching. Check attachment/privacy
   handling. No evidence mailbox is currently approved; do not publish one.
5. Only then set the number, upload-ready flag, recording flag, and enable flag in the
   separately approved release. Do not turn on SMS merely because the number
   supports SMS in the provider console.
6. Complete toll-free messaging verification and test the real inbound text
   workflow (including evidence-sharing instructions) before setting SMS ready.
   Until then the site explicitly directs callers to their secure upload link.
7. Email is a later, separately gated option: provision a dedicated
   `evidence@scamcomplaints.org` mailbox/MX and enable the inbound adapter, then
   verify a synthetic attachment and report-reference match before marking it ready.

## Verification

- Install: `bun install --frozen-lockfile` (repo has `bun.lock`, not npm lockfile).
- Targeted tests: `bun test tests/phoneIntake.test.jsx`.
- All tests: `bun test`.
- Production build: `bun run build`. No database credentials are needed for this
  CTA or its tests; existing API prerender warnings may appear at base and head.
- No lint or typecheck scripts/configuration exist in this JavaScript repository.
  `next lint` prompts for setup; do not silently install a lint stack in this feature.
- Visual QA: inspect `/` and `/case-builder` at mobile, tablet and desktop with
  prelaunch, enabled voice + pending SMS, and enabled SMS settings. Test config
  branches with synthetic email only. No production submissions are needed.

## Server-only follow-up email relay (future launch route, not live)

`POST /api/phone-intake/follow-up-email` is for the trusted phone-intake service
only. It uses the site's existing `BREVO_API_KEY` with the existing sender
`noreply@scamcomplaints.org`. No key is exposed to the client; no personal inbox
or evidence reply-to is configured. Do not call this endpoint with real
recipients while testing this branch.

After David approves deployment, configure a dedicated cryptographically random
`PHONE_INTAKE_EMAIL_TOKEN` (32–256 characters) in Vercel and use the same secret
as `FOLLOWUP_EMAIL_TOKEN` on the intake service. Set that service's
`FOLLOWUP_EMAIL_URL` to
`https://scamcomplaints.org/api/phone-intake/follow-up-email`. Confirm the existing
Brevo sender/key is usable in Vercel. No environment setting or deployment is
performed by this PR.

The authenticated client must call this route **only after the caller explicitly
consents to the follow-up**. Payload must contain exactly:

```json
{
  "email": "caller@example.org",
  "caseNumber": "SC-20261201-ABC123",
  "evidenceUploadUrl": "https://agents.socialcatfish.com/complaints/evidence/abcdefghijklmnop_0123456789ABCDE"
}
```

- Require `Authorization: Bearer <PHONE_INTAKE_EMAIL_TOKEN>` and JSON content type.
  Authentication hashes both values to fixed-length SHA-256 buffers before
  constant-time comparison. No cookie/session auth or client-provided sender.
- At most 4096 body bytes, including streamed bodies without Content-Length.
  Only a single recipient is allowed. Case reference is 1–64 letters/digits/`_`/`-`.
- Upload URL must match exactly
  `https://agents.socialcatfish.com/complaints/evidence/[A-Za-z0-9_-]{32}`.
  No query, hash, alternate host, redirect, path traversal or HTML.
- Fixed plain-text message only, no arbitrary subject/content/header fields.
  Provider fetch has an 8-second abort timeout, with redirects disabled.
- On Brevo 201 with a valid messageId, return HTTP 202:
  `{"ok":true,"status":"accepted","messageId":"<provider-id>"}`.
  Acceptance is **not** a delivery guarantee. The authenticated service must
  preserve follow-up state; do not blindly retry ambiguous network/502/504
  outcomes because provider acceptance could have occurred before the timeout.
- Errors are generic JSON (`400/401/413/415/502/503/504`). Responses use
  `Cache-Control: no-store`. No email, upload token, secret or provider error is
  logged or echoed. Provider messageId is the only provider response returned.
- Tests mock every provider call; no live emails or Supabase operations.
