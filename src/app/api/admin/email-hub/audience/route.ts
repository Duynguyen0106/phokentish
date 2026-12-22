import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin";
import { countAudience } from "@/lib/db/email-hub-store";
import { isIsoDate, parseAudience } from "@/lib/email-hub/validate";

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const audience = parseAudience(
      request.nextUrl.searchParams.get("audience") || "marketing",
    );
    if (!audience) {
      return NextResponse.json(
        { error: "Choose a marketing or closure audience" },
        { status: 400 },
      );
    }
    const closureDate =
      request.nextUrl.searchParams.get("date") || undefined;
    if (audience === "closure" && closureDate && !isIsoDate(closureDate)) {
      return NextResponse.json(
        { error: "Closure date must be YYYY-MM-DD" },
        { status: 400 },
      );
    }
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
