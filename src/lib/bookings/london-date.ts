import { addDays, addMinutes, format, parse } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { MAX_ADVANCE_DAYS, MIN_LEAD_MINUTES } from "../constants";
import { getServiceWindowsForDate } from "./service-windows";

const VENUE_TZ = "Europe/London";

/** Calendar yyyy-MM-dd in Europe/London. */
export function londonDateString(date: Date = new Date()): string {
  return format(toZonedTime(date, VENUE_TZ), "yyyy-MM-dd");
}

export function addCalendarDays(date: string, days: number): string {
  return format(addDays(parse(date, "yyyy-MM-dd", new Date()), days), "yyyy-MM-dd");
}

/**
 * Earliest date a guest can still book online (3-hour lead + last seating).
 * After the last bookable slot today, returns tomorrow.
 */
export function firstBookableDateString(now: Date = new Date()): string {
  const today = londonDateString(now);
  const windows = getServiceWindowsForDate(today);
  const lastClose = windows[windows.length - 1]?.close ?? "21:30";
  const [closeH, closeM] = lastClose.split(":").map(Number);
  // Last seating is one interval before close; use 30 minutes to match default.
  const lastSlotMinutes = closeH * 60 + closeM - 30;
  const lastSlotH = Math.floor(lastSlotMinutes / 60);
  const lastSlotM = lastSlotMinutes % 60;
  const lastSlot = `${String(lastSlotH).padStart(2, "0")}:${String(lastSlotM).padStart(2, "0")}`;
  const lastBookableInstant = fromZonedTime(`${today}T${lastSlot}:00`, VENUE_TZ);
  const minBookingTime = addMinutes(now, MIN_LEAD_MINUTES);

  if (minBookingTime <= lastBookableInstant) return today;
  return addCalendarDays(today, 1);
}

export function maxBookableDateString(now: Date = new Date()): string {
  return addCalendarDays(londonDateString(now), MAX_ADVANCE_DAYS);
}
