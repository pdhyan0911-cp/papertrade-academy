import type { Metadata } from "next";
import { Announcements } from "@/components/site/announcements";
import { CalendarView } from "@/components/site/calendar-view";
import { EVENTS, CALENDAR_CHECKED, SCHEDULE_ENDS } from "@/lib/calendar";
import { T } from "@/components/t";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Economic and market calendar",
  description: "Dates of Federal Reserve and RBI decisions, US inflation and jobs reports, and NSE and US stock market holidays, copied from the official schedules.",
  path: "/calendar",
});

const endLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${SCHEDULE_ENDS}T00:00:00Z`));

export default function CalendarPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-5 sm:pt-14">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        <T k="cal.title" />
      </h1>
      <p className="mt-4 text-[17px] leading-relaxed text-muted">
        <T k="cal.lead" />
      </p>
      <p className="mt-3 text-[13px] text-faint">
        <T k="cal.checked" vars={{ date: CALENDAR_CHECKED }} /> <T k="cal.end" vars={{ date: endLabel }} /> <T k="cal.englishOnly" />
      </p>

      <div className="mt-8">
        <CalendarView events={EVENTS} />
      </div>

      <div className="mt-14">
        <Announcements />
      </div>
    </div>
  );
}
