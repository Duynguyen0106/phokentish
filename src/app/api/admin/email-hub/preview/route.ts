import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { previewCampaignEmail } from "@/lib/email-hub/send";
import type { EmailAudienceKind } from "@/lib/email-hub/types";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const preview = previewCampaignEmail(
      {
        templateId: String(body.templateId ?? "blank"),
        subject: String(body.subject ?? ""),
        body: String(body.body ?? ""),
        audience: (body.audience as EmailAudienceKind) || "marketing",
        closureDate: body.closureDate || undefined,
        reason: body.reason || undefined,
        reopenDate: body.reopenDate || undefined,
        offer: body.offer || undefined,
      },
      String(body.recipientEmail ?? "guest@example.com"),
      String(body.customerName ?? "Alex"),
    );
    return NextResponse.json({ preview });
  } catch (error) {
    console.error("[admin/email-hub/preview:POST]", error);
    return NextResponse.json(
      { error: "Failed to preview email" },
      { status: 500 },
    );
  }
}
