import { NextRequest, NextResponse } from "next/server";
import { unsubscribeMarketingEmail } from "@/lib/db/email-hub-store";
import {
  normalizeEmail,
  verifyUnsubscribeToken,
} from "@/lib/email-hub/unsubscribe";

async function readUnsubscribeInput(request: NextRequest): Promise<{
  email: string;
  token: string;
}> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as Record<string, unknown>;
    return {
      email: normalizeEmail(String(body.email ?? "")),
      token: String(body.token ?? ""),
    };
  }

  const form = await request.formData();
  const email =
    String(form.get("email") ?? "") ||
    request.nextUrl.searchParams.get("email") ||
    "";
  const token =
    String(form.get("token") ?? "") ||
    request.nextUrl.searchParams.get("token") ||
    "";
  return { email: normalizeEmail(email), token };
}

export async function POST(request: NextRequest) {
  try {
    const { email, token } = await readUnsubscribeInput(request);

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
