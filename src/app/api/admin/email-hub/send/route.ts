import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import {
  continueCampaign,
  retryCampaign,
  startCampaign,
} from "@/lib/email-hub/send";
import { parseCampaignDraft } from "@/lib/email-hub/validate";

function statusForError(message: string): number {
  if (
    message.includes("required") ||
    message.includes("Unknown") ||
    message.includes("Choose") ||
    message.includes("must be") ||
    message.includes("Add the") ||
    message.includes("No recipients") ||
    message.includes("not configured") ||
    message.includes("No email provider") ||
    message.includes("blocked") ||
    message.includes("not found")
  ) {
    return message.includes("not found") ? 404 : 400;
  }
  return 500;
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body.campaignId) {
      const campaignId = String(body.campaignId);
      const result = body.retry
        ? await retryCampaign(campaignId)
        : await continueCampaign(campaignId);
      return NextResponse.json(result);
    }

    const draft = parseCampaignDraft(body, { requireCopy: true });
    const result = await startCampaign(draft);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send campaign";
    console.error("[admin/email-hub/send:POST]", error);
    return NextResponse.json(
      { error: message },
      { status: statusForError(message) },
    );
  }
}
