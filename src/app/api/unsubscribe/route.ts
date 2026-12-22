import { NextRequest, NextResponse } from "next/server";
import { unsubscribeMarketingEmail } from "@/lib/db/email-hub-store";
import {
  normalizeEmail,
  verifyUnsubscribeToken,
} from "@/lib/email-hub/unsubscribe";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const token = String(body.token ?? "");

    if (!verifyUnsubscribeToken(email, token)) {
      return NextResponse.json(
        { error: "This unsubscribe link is invalid or expired." },
        { status: 400 },
      );
    }

    await unsubscribeMarketingEmail(email);
    return NextResponse.json({
      ok: true,
      message: "You have been unsubscribed from Pho Kentish restaurant news.",
    });
  } catch (error) {
    console.error("[unsubscribe:POST]", error);
    return NextResponse.json(
      { error: "Could not unsubscribe. Please try again or call us." },
      { status: 500 },
    );
  }
}
