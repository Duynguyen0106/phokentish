import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { resolveStaffNotificationEmail } from "@/lib/notifications/config";
import { sendTestCampaignEmail } from "@/lib/email-hub/send";
import {
  isValidEmailAddress,
  parseCampaignDraft,
} from "@/lib/email-hub/validate";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const draft = parseCampaignDraft(body, { requireCopy: true });
    const to =
      String(body.to ?? "").trim() || resolveStaffNotificationEmail();
    if (!isValidEmailAddress(to)) {
      return NextResponse.json(
        { error: "Enter a valid test email address" },
        { status: 400 },
      );
    }
    const result = await sendTestCampaignEmail(draft, to);

    if (!result.ok) {
      const status =
        result.error?.includes("required") || result.error?.includes("Add the")
          ? 400
          : 502;
      return NextResponse.json(
        { ok: false, error: result.error, recipient: to },
        { status },
      );
    }

    return NextResponse.json({
      ok: true,
      recipient: to,
      message: `Test email sent to ${to}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send test email";
    console.error("[admin/email-hub/test:POST]", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
