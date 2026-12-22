import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { continueCampaign, startCampaign } from "@/lib/email-hub/send";
import type { EmailAudienceKind } from "@/lib/email-hub/types";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (body.campaignId) {
      const result = await continueCampaign(String(body.campaignId));
      return NextResponse.json(result);
    }

    const result = await startCampaign({
      templateId: String(body.templateId ?? "blank"),
      subject: String(body.subject ?? ""),
      body: String(body.body ?? ""),
      audience: (body.audience as EmailAudienceKind) || "marketing",
      closureDate: body.closureDate || undefined,
      reason: body.reason || undefined,
      reopenDate: body.reopenDate || undefined,
      offer: body.offer || undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send campaign";
    const status =
      message.includes("required") ||
      message.includes("Unknown") ||
      message.includes("Choose") ||
      message.includes("No recipients") ||
      message.includes("not configured")
        ? 400
        : 500;
    console.error("[admin/email-hub/send:POST]", error);
    return NextResponse.json({ error: message }, { status });
  }
}
