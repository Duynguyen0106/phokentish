import { addDays, addMinutes, format, isBefore, parse, startOfDay } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import {
  MAX_ADVANCE_DAYS,
  MIN_LEAD_MINUTES,
} from "../constants";
import { getResolvedLocation } from "../db/settings-store";
import { isDateBlackout } from "../db/blackout-store";
import { getD1 } from "../db/d1";
import * as d1 from "../db/d1-store";
import { getBookingsForSlot } from "../db/store";
import type { AvailabilitySlot, Booking, LocationSlug } from "../types";
import { getServiceWindowsForDate } from "./service-windows";

const VENUE_TZ = "Europe/London";

function parseTime(time: string): Date {
  return parse(time, "HH:mm", new Date());
}

function formatTime(date: Date): string {
  return format(date, "HH:mm");
}

export function generateTimeSlots(
  openTime: string,
  closeTime: string,
  intervalMinutes: number,
): string[] {
  const interval =
    Number.isFinite(intervalMinutes) && intervalMinutes > 0
      ? Math.min(Math.floor(intervalMinutes), 180)
      : 30;
  const slots: string[] = [];
  let current = parseTime(openTime);
  const end = parseTime(closeTime);
  // Hard cap prevents runaway loops from bad admin settings.
  const maxSlots = 96;

  while (isBefore(current, end) && slots.length < maxSlots) {
    slots.push(formatTime(current));
    current = addMinutes(current, interval);
  }

  return slots;
}

function slotsForDate(
  date: string,
  intervalMinutes: number,
  fallbackOpen: string,
  fallbackClose: string,
): string[] {
  const windows = getServiceWindowsForDate(date);
  if (windows.length === 0) {
    return generateTimeSlots(fallbackOpen, fallbackClose, intervalMinutes);
  }

  return windows.flatMap((window) =>
    generateTimeSlots(window.open, window.close, intervalMinutes),
  );
}

function londonToday(): Date {
  return startOfDay(toZonedTime(new Date(), VENUE_TZ));
}

function londonSlotInstant(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time}:00`, VENUE_TZ);
}

async function bookingsByTimeForDate(
  locationSlug: LocationSlug,
  date: string,
): Promise<{ map: Map<string, Booking[]>; batched: boolean }> {
  const map = new Map<string, Booking[]>();
  const db = await getD1();
  if (!db) return { map, batched: false };

  const bookings = await d1.d1GetBookingsForDate(db, locationSlug, date);
  for (const booking of bookings) {
    const list = map.get(booking.time) ?? [];
    list.push(booking);
    map.set(booking.time, list);
  }
  return { map, batched: true };
}

export async function getAvailability(
  locationSlug: LocationSlug,
  date: string,
  partySize: number,
): Promise<AvailabilitySlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];

  const guests =
    Number.isFinite(partySize) && partySize > 0 ? Math.floor(partySize) : 2;

  const location = await getResolvedLocation(locationSlug);
  const interval =
    Number.isFinite(location.slotIntervalMinutes) &&
    location.slotIntervalMinutes > 0
      ? location.slotIntervalMinutes
      : 30;
  const maxCovers =
    Number.isFinite(location.maxCoversPerSlot) && location.maxCoversPerSlot > 0
      ? location.maxCoversPerSlot
      : 20;

  // Compare calendar strings in London to avoid Worker TZ edge cases.
  const todayStr = format(londonToday(), "yyyy-MM-dd");
  const maxDateStr = format(addDays(londonToday(), MAX_ADVANCE_DAYS), "yyyy-MM-dd");
  if (date < todayStr || date > maxDateStr) {
    return [];
  }

  const allSlots = slotsForDate(
    date,
    interval,
    location.openTime || "12:00",
    location.closeTime || "21:30",
  );

  if (await isDateBlackout(locationSlug, date)) {
    return allSlots.map((time) => ({
      time,
      available: false,
      remainingCovers: 0,
    }));
  }

  const now = new Date();
  const minBookingTime = addMinutes(now, MIN_LEAD_MINUTES);
  const { map: byTime, batched } = await bookingsByTimeForDate(
    locationSlug,
    date,
  );

  const availability = await Promise.all(
    allSlots.map(async (time) => {
      if (londonSlotInstant(date, time) < minBookingTime) {
        return {
          time,
          available: false,
          remainingCovers: 0,
        };
      }

      const existing = batched
        ? (byTime.get(time) ?? [])
        : await getBookingsForSlot(locationSlug, date, time);
      const usedCovers = existing.reduce((sum, b) => sum + b.partySize, 0);
      const remainingCovers = maxCovers - usedCovers;

      return {
        time,
        available: remainingCovers >= guests,
        remainingCovers: Math.max(0, remainingCovers),
      };
    }),
  );

  return availability;
}

export async function isSlotAvailable(
  locationSlug: LocationSlug,
  date: string,
  time: string,
  partySize: number,
): Promise<boolean> {
  const slots = await getAvailability(locationSlug, date, partySize);
  const slot = slots.find((s) => s.time === time);
  return slot?.available ?? false;
}

/** After insert: ensure the slot is not over capacity; undo if raced. */
export async function enforceSlotCapacityOrRollback(
  booking: Booking,
): Promise<boolean> {
  const location = await getResolvedLocation(booking.locationSlug);
  const existing = await getBookingsForSlot(
    booking.locationSlug,
    booking.date,
    booking.time,
  );
  const usedCovers = existing.reduce((sum, b) => sum + b.partySize, 0);
  if (usedCovers <= location.maxCoversPerSlot) return true;

  const db = await getD1();
  if (db) {
    await d1.d1DeleteBooking(db, booking.id);
  } else {
    const { updateBooking } = await import("../db/store");
    await updateBooking(booking.id, { status: "cancelled" });
  }
  return false;
}
