import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { countAudience } from "@/lib/db/email-hub-store";
import type { EmailAudienceKind } from "@/lib/email-hub/types";

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const audience = (request.nextUrl.searchParams.get("audience") ||
      "marketing") as EmailAudienceKind;
    const closureDate =
      request.nextUrl.searchParams.get("date") || undefined;
    const result = await countAudience({ audience, closureDate });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[admin/email-hub/audience:GET]", error);
    return NextResponse.json(
      { error: "Failed to count recipients" },
      { status: 500 },
    );
  }
}
