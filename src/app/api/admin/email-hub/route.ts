import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { listCampaigns } from "@/lib/db/email-hub-store";
import {
  isEmailConfigured,
  resolveEmailProvider,
  shouldSkipGuestEmail,
} from "@/lib/notifications/config";
import { EMAIL_TEMPLATES } from "@/lib/email-hub/templates";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const campaigns = await listCampaigns(20);
    return NextResponse.json({
      templates: EMAIL_TEMPLATES,
      campaigns,
      emailConfigured: isEmailConfigured(),
      emailProvider: resolveEmailProvider(),
      guestEmailBlocked: shouldSkipGuestEmail(),
    });
  } catch (error) {
    console.error("[admin/email-hub:GET]", error);
    return NextResponse.json(
      { error: "Failed to load email hub" },
      { status: 500 },
    );
  }
}
