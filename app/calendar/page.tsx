import { CalendarView } from "@/components/CalendarView";

// The "Calendar" tab — birthdays, MLR events and the viewer's house on one month
// view, each switchable on/off. Browsable signed out (events are public); the
// birthdays and house calendars appear once someone's a verified member.
export default function CalendarPage() {
  return (
    <div className="space-y-4 pt-4">
      <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
      <CalendarView />
    </div>
  );
}
