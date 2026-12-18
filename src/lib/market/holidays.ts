/**
 * Exchange holiday calendars.
 *
 * Sources, all read on 16 December 2026:
 *  - India: NSE circular NSE/FAOP/71777 of 12 December 2025, "Trading holidays for the calendar year 2026".
 *    The currency derivatives circular NSE/CD/71962 lists the same days, so INR forex pairs follow it too.
 *    NSE had not published a 2027 list at that date, so 2027 is deliberately absent.
 *  - United States: NYSE "Holidays & Trading Hours" for 2026 and 2027 (Nasdaq follows the same days).
 *
 * Not modelled: special sessions (Muhurat trading, Budget day), holidays declared at short notice,
 * CME/COMEX holiday hours, and any year not listed in COVERED_YEARS.
 */

export type CalendarId = "IN" | "US";

export interface Holiday {
  /** Local calendar date in the exchange's own time zone, YYYY-MM-DD. */
  date: string;
  name: string;
}

/** Weekday trading holidays on NSE. Holidays that fall on a weekend are already closed days. */
export const IN_HOLIDAYS: readonly Holiday[] = [
  { date: "2026-01-26", name: "Republic Day" },
  { date: "2026-03-03", name: "Holi" },
  { date: "2026-03-26", name: "Shri Ram Navami" },
  { date: "2026-03-31", name: "Shri Mahavir Jayanti" },
  { date: "2026-04-03", name: "Good Friday" },
  { date: "2026-04-14", name: "Dr. Baba Saheb Ambedkar Jayanti" },
  { date: "2026-05-01", name: "Maharashtra Day" },
  { date: "2026-05-28", name: "Bakri Id" },
  { date: "2026-06-26", name: "Muharram" },
  { date: "2026-09-14", name: "Ganesh Chaturthi" },
  { date: "2026-10-02", name: "Mahatma Gandhi Jayanti" },
  { date: "2026-10-20", name: "Dussehra" },
  { date: "2026-11-10", name: "Diwali-Balipratipada" },
  { date: "2026-11-24", name: "Prakash Gurpurb Sri Guru Nanak Dev" },
  { date: "2026-12-25", name: "Christmas" },
];

/** NYSE and Nasdaq full-day closures. */
export const US_HOLIDAYS: readonly Holiday[] = [
  { date: "2026-01-01", name: "New Year's Day" },
  { date: "2026-01-19", name: "Martin Luther King Jr. Day" },
  { date: "2026-02-16", name: "Washington's Birthday" },
  { date: "2026-04-03", name: "Good Friday" },
  { date: "2026-05-25", name: "Memorial Day" },
  { date: "2026-06-19", name: "Juneteenth" },
  { date: "2026-07-03", name: "Independence Day (observed)" },
  { date: "2026-09-07", name: "Labor Day" },
  { date: "2026-11-26", name: "Thanksgiving Day" },
  { date: "2026-12-25", name: "Christmas Day" },
  { date: "2027-01-01", name: "New Year's Day" },
  { date: "2027-01-18", name: "Martin Luther King Jr. Day" },
  { date: "2027-02-15", name: "Washington's Birthday" },
  { date: "2027-03-26", name: "Good Friday" },
  { date: "2027-05-31", name: "Memorial Day" },
  { date: "2027-06-18", name: "Juneteenth (observed)" },
  { date: "2027-07-05", name: "Independence Day (observed)" },
  { date: "2027-09-06", name: "Labor Day" },
  { date: "2027-11-25", name: "Thanksgiving Day" },
  { date: "2027-12-24", name: "Christmas Day (observed)" },
];

/** US sessions that end at 1:00 p.m. Eastern. */
export const US_EARLY_CLOSES: readonly Holiday[] = [
  { date: "2026-11-27", name: "Day after Thanksgiving" },
  { date: "2026-12-24", name: "Christmas Eve" },
  { date: "2027-11-26", name: "Day after Thanksgiving" },
];

/** Calendar years for which the lists above are complete. */
export const COVERED_YEARS: Record<CalendarId, readonly number[]> = {
  IN: [2026],
  US: [2026, 2027],
};

const byDate = (list: readonly Holiday[]) => new Map(list.map((h) => [h.date, h.name]));
const HOLIDAYS: Record<CalendarId, Map<string, string>> = { IN: byDate(IN_HOLIDAYS), US: byDate(US_HOLIDAYS) };
const EARLY = byDate(US_EARLY_CLOSES);

/** The holiday's name when the exchange is closed all day on this local date, otherwise null. */
export function holidayName(calendar: CalendarId, localDate: string): string | null {
  return HOLIDAYS[calendar].get(localDate) ?? null;
}

/** The reason the US session ends at 1:00 p.m. on this local date, otherwise null. */
export function earlyCloseName(localDate: string): string | null {
  return EARLY.get(localDate) ?? null;
}

/** Whether holiday data exists for the year of this date. When false, holidays are simply not known. */
export function isCovered(calendar: CalendarId, localDate: string): boolean {
  return COVERED_YEARS[calendar].includes(Number(localDate.slice(0, 4)));
}

/** All holidays on or after a local date, soonest first, limited to a count. */
export function upcomingHolidays(calendar: CalendarId, fromLocalDate: string, limit = 5): Holiday[] {
  const list = calendar === "IN" ? IN_HOLIDAYS : US_HOLIDAYS;
  return list.filter((h) => h.date >= fromLocalDate).slice(0, limit);
}
