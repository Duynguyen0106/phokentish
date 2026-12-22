import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { previewCampaignEmail } from "@/lib/email-hub/send";
import { parseCampaignDraft } from "@/lib/email-hub/validate";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const draft = parseCampaignDraft(body, { requireClosureDate: false });
    const preview = previewCampaignEmail(
      draft,
      String(body.recipientEmail ?? "guest@example.com"),
      String(body.customerName ?? "Alex"),
    );
    return NextResponse.json({ preview });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to preview email";
    console.error("[admin/email-hub/preview:POST]", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
