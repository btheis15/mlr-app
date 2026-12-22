import { BackLink } from "@/components/BackLink";
import { CalendarView } from "@/components/CalendarView";

// The Calendar screen (from the Calendar tile on Home) — birthdays, MLR events and the viewer's house on one month
// view, each switchable on/off. Browsable signed out (events are public); the
// birthdays and house calendars appear once someone's a verified member.
export default function CalendarPage() {
  return (
    <div className="space-y-4 pt-1">
      <BackLink href="/" label="Home" />
      <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
      <CalendarView />
    </div>
  );
}
