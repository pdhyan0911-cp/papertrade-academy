import { IN_HOLIDAYS, US_EARLY_CLOSES, US_HOLIDAYS } from "./market/holidays";

/**
 * A calendar of SCHEDULED events, copied from the official publishers' own schedules and read on
 * 16 December 2026. It is not a data feed: it holds dates, not figures, and it stops where the
 * publishers' schedules stop. Check the source link before relying on a date.
 */

export type EventKind = "central_bank" | "inflation" | "jobs" | "holiday";
export type Region = "US" | "IN";

export interface CalendarEvent {
  id: string;
  /** Local date where the event happens, YYYY-MM-DD. */
  date: string;
  /** Local 24-hour time when the publisher states one. */
  time?: string;
  /** Short label for the time zone of `time`. */
  zone?: "ET" | "IST";
  region: Region;
  kind: EventKind;
  title: string;
  note?: string;
  source: { name: string; url: string };
}

export const CALENDAR_CHECKED = "16 December 2026";

const FED = { name: "Federal Reserve", url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" };
const BLS_CPI = { name: "US Bureau of Labor Statistics", url: "https://www.bls.gov/schedule/news_release/cpi.htm" };
const BLS_JOBS = { name: "US Bureau of Labor Statistics", url: "https://www.bls.gov/schedule/news_release/empsit.htm" };
const RBI = { name: "Reserve Bank of India", url: "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62422" };
const NSE = { name: "NSE circular NSE/FAOP/71777", url: "https://nsearchives.nseindia.com/content/circulars/FAOP71777.pdf" };
const NYSE = { name: "NYSE", url: "https://www.nyse.com/trade/hours-calendars" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2027-01" is the month named in `refMonth`: data for that month is published about two weeks later. */
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

// [release date, month the data is about]
const CPI: ReadonlyArray<readonly [string, string]> = [
  ["2027-01-13", "2026-12"], ["2027-02-11", "2027-01"], ["2027-03-10", "2027-02"], ["2027-04-13", "2027-03"],
  ["2027-05-12", "2027-04"], ["2027-06-10", "2027-05"], ["2027-07-14", "2027-06"], ["2027-08-11", "2027-07"],
  ["2027-09-14", "2027-08"], ["2027-10-14", "2027-09"], ["2027-11-10", "2027-10"], ["2027-12-10", "2027-11"],
];
const JOBS: ReadonlyArray<readonly [string, string]> = [
  ["2027-01-08", "2026-12"], ["2027-02-05", "2027-01"], ["2027-03-05", "2027-02"], ["2027-04-02", "2027-03"],
  ["2027-05-07", "2027-04"], ["2027-06-04", "2027-05"], ["2027-07-02", "2027-06"], ["2027-08-06", "2027-07"],
  ["2027-09-03", "2027-08"], ["2027-10-08", "2027-09"], ["2027-11-05", "2027-10"], ["2027-12-03", "2027-11"],
];
// [first day, last day, includes economic projections, strategy meeting]
const FOMC: ReadonlyArray<readonly [string, string, boolean, boolean]> = [
  ["2027-01-26", "2027-01-27", false, false], ["2027-03-16", "2027-03-17", true, false],
  ["2027-04-27", "2027-04-28", false, false], ["2027-06-08", "2027-06-09", true, false],
  ["2027-07-27", "2027-07-28", false, false], ["2027-09-14", "2027-09-15", true, false],
  ["2027-10-26", "2027-10-27", false, true], ["2027-11-16", "2027-11-17", true, false],
];

const dayOf = (ymd: string) => `${Number(ymd.slice(8))} ${MONTHS[Number(ymd.slice(5, 7)) - 1].slice(0, 3)}`;

const scheduled: CalendarEvent[] = [
  ...CPI.map(([date, ref]): CalendarEvent => ({
    id: `us-cpi-${date}`, date, time: "08:30", zone: "ET", region: "US", kind: "inflation",
    title: `US consumer prices (CPI), ${monthLabel(ref)}`, source: BLS_CPI,
  })),
  ...JOBS.map(([date, ref]): CalendarEvent => ({
    id: `us-jobs-${date}`, date, time: "08:30", zone: "ET", region: "US", kind: "jobs",
    title: `US jobs report, ${monthLabel(ref)}`, source: BLS_JOBS,
  })),
  ...FOMC.map(([first, last, projections, strategy]): CalendarEvent => ({
    id: `us-fomc-${last}`, date: last, region: "US", kind: "central_bank",
    title: strategy ? "US Federal Reserve strategy meeting ends" : "US Federal Reserve meeting ends",
    note: `Two-day FOMC meeting, ${dayOf(first)} to ${dayOf(last)}.${projections ? " Includes the Fed's economic projections." : ""} Dates are tentative until the committee confirms them.`,
    source: FED,
  })),
  {
    id: "in-rbi-2027-02-05", date: "2027-02-05", region: "IN", kind: "central_bank",
    title: "RBI interest rate decision", note: "Monetary Policy Committee meets 3 to 5 Feb. RBI had not published meeting dates after this one.", source: RBI,
  },
];

const holidays: CalendarEvent[] = [
  ...IN_HOLIDAYS.map((h): CalendarEvent => ({ id: `in-hol-${h.date}`, date: h.date, region: "IN", kind: "holiday", title: `India stock market closed: ${h.name}`, source: NSE })),
  ...US_HOLIDAYS.map((h): CalendarEvent => ({ id: `us-hol-${h.date}`, date: h.date, region: "US", kind: "holiday", title: `US stock market closed: ${h.name}`, source: NYSE })),
  ...US_EARLY_CLOSES.map((h): CalendarEvent => ({ id: `us-early-${h.date}`, date: h.date, time: "13:00", zone: "ET", region: "US", kind: "holiday", title: `US stock market closes early: ${h.name}`, source: NYSE })),
];

const byWhen = (a: CalendarEvent, b: CalendarEvent) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.id.localeCompare(b.id);

/** Every event the site knows about, soonest first. */
export const EVENTS: readonly CalendarEvent[] = [...scheduled, ...holidays].sort(byWhen);

export const KIND_ORDER: readonly EventKind[] = ["central_bank", "inflation", "jobs", "holiday"];

export interface EventFilter {
  region?: Region;
  kind?: EventKind;
}

/** Events on or after a local date, soonest first, optionally filtered. */
export function upcomingEvents(fromDate: string, filter: EventFilter = {}, limit?: number): CalendarEvent[] {
  const list = EVENTS.filter((e) => e.date >= fromDate && (!filter.region || e.region === filter.region) && (!filter.kind || e.kind === filter.kind));
  return limit ? list.slice(0, limit) : list;
}

/** Group events by "YYYY-MM", keeping order. */
export function groupByMonth(events: readonly CalendarEvent[]): Array<{ month: string; label: string; events: CalendarEvent[] }> {
  const groups: Array<{ month: string; label: string; events: CalendarEvent[] }> = [];
  for (const e of events) {
    const month = e.date.slice(0, 7);
    let g = groups.at(-1);
    if (!g || g.month !== month) {
      g = { month, label: monthLabel(month), events: [] };
      groups.push(g);
    }
    g.events.push(e);
  }
  return groups;
}

/** Last date the calendar has any scheduled (non-holiday) event for. */
export const SCHEDULE_ENDS = scheduled.reduce((max, e) => (e.date > max ? e.date : max), "0000-00-00");

/** A calm, neutral sentence about why each kind of event is watched. It is not a forecast and not advice. */
export const KIND_NOTES: Record<EventKind, string> = {
  central_bank: "Central banks set the cost of borrowing. Changes, or hints of changes, can move currencies, bonds and shares.",
  inflation: "Shows how fast consumer prices are rising. Interest-rate expectations often shift on it.",
  jobs: "Shows how many jobs were added and how many people are unemployed. It is a read on how the economy is doing.",
  holiday: "The exchange is shut or ends early. Orders in this simulator follow the same days.",
};
