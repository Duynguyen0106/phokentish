import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { getAvailability } from "@/lib/bookings/availability";
import type { LocationSlug } from "@/lib/types";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const location = searchParams.get("location") as LocationSlug | null;
    const date = searchParams.get("date");
    const partySizeRaw = searchParams.get("partySize") ?? "2";
    const partySize = Number.parseInt(partySizeRaw, 10);

    if (!location || !date) {
      return NextResponse.json(
        { error: "location and date are required" },
        { status: 400 },
      );
    }

    if (location !== "kentish-town") {
      return NextResponse.json({ error: "Invalid location" }, { status: 400 });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const slots = await getAvailability(
      location,
      date,
      Number.isFinite(partySize) ? partySize : 2,
    );
    return NextResponse.json({ slots });
  } catch (error) {
    console.error("[api/availability]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load availability",
      },
      { status: 500 },
    );
  }
}
