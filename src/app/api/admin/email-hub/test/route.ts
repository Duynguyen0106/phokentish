import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { resolveStaffNotificationEmail } from "@/lib/notifications/config";
import { sendTestCampaignEmail } from "@/lib/email-hub/send";
import type { EmailAudienceKind } from "@/lib/email-hub/types";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const to =
      String(body.to ?? "").trim() || resolveStaffNotificationEmail();
    const result = await sendTestCampaignEmail(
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
      to,
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, recipient: to },
        { status: 502 },
      );
    }

    return NextResponse.json({
      ok: true,
      recipient: to,
      message: `Test email sent to ${to}`,
    });
  } catch (error) {
    console.error("[admin/email-hub/test:POST]", error);
    return NextResponse.json(
      { error: "Failed to send test email" },
      { status: 500 },
    );
  }
}
