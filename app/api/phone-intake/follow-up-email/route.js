import { createFollowUpEmailHandler } from "../../../../lib/phoneIntakeEmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function POST(request) {
  return createFollowUpEmailHandler()(request);
}
