"use client";

import { useState } from "react";
import { useDemoDate } from "@/lib/DemoDateProvider";
import { useEvents } from "@/lib/hooks";
import { useFestSeason } from "@/lib/useFestSeason";
import { EMPTY_SUMMARY, effectiveStatus, eventDays, goingByDay } from "@/lib/events";
import { formatDateLong } from "@/lib/format";
import { useIdentity } from "@/components/IdentityProvider";
import { AttendanceControl } from "@/components/AttendanceControl";
import { EventSheet } from "@/components/EventSheet";
import { useGuest } from "@/components/Guard";
import { familyFestEventId } from "@/lib/data";

// The Family Fest RSVP, surfaced near the top of the Family Fest hub: tap Going or
// Can't make (no Maybe for fest planning), see how many are here each day, and tap
// through to pick your days / see who's coming (the shared EventSheet). Scoped to
// the synthesized Family Fest event so it's the same attendance shown on Home and
// /events. Renders nothing until mounted/loaded.
//
// ⚠️ Takes the fest YEAR from the caller rather than pinning an id. This was a
// hardcoded `family-fest-2026`, which meant the moment a 2027 fest was created
// the hub counted down to next summer while this card still collected RSVPs
// against the 2026 event — offering 2026's days to pick from, and showing people
// as already "going" because they'd answered for last year. Each fest year is
// now its own synthesized event (`festResortEvent`, lib/events.ts).
export function FestRsvp({ year, title, note }: { year: number; title?: string; note?: string }) {
  const FEST_EVENT_ID = familyFestEventId(year);
  const { today } = useDemoDate();
  const { isAdmin } = useIdentity();
  const { events, summaries, mine, loading, setStatus } = useEvents();
  // Guests can't read event_attendance (RLS lockdown, 0081) — their counts are
  // all zero, so show a sign-in nudge instead of a false "No RSVPs yet".
  const { guest, promptSignIn } = useGuest();
  const [open, setOpen] = useState(false);
  // Which day to open the sheet on (null = the overview / "Everyone").
  const [focusDay, setFocusDay] = useState<string | null>(null);
  // Once you're going + have days, the card collapses to a compact summary so
  // the big day picker isn't in the way; "Change" re-expands it.
  const [expanded, setExpanded] = useState(false);
  const openSheet = (day: string | null = null) => {
    setFocusDay(day);
    setOpen(true);
  };

  // Hooks must run unconditionally (before any early return below), so this
  // is computed with fallbacks even before `event` resolves — getFestSeason
  // degrades to "off-season" on empty/invalid dates, never throws.
  const event = events.find((e) => e.id === FEST_EVENT_ID);
  const season = useFestSeason(event?.startDate ?? "", event?.endDate ?? event?.startDate ?? "");

  if (!today || loading) return null;
  if (!event) return null;
  // Once the week has actually started there's nothing left to RSVP for —
  // FestStatus's "Happening today"/wrap takeover already covers you. Keeping
  // this card around post-start would just be a stale "are you coming?" nag
  // during/after the thing you're already at. `isConcluded` is the same point
  // carried past the wrap tail: "You're in for Family Fest ✅ · you're here all
  // week" was still on the hub weeks after the fest ended.
  if (season?.isLive || season?.isWrap || season?.isConcluded) return null;

  const m = mine[event.id] ?? null;
  const myStatus = m ? effectiveStatus(m.status, m.days) : null;
  const summary = summaries[event.id] ?? EMPTY_SUMMARY;
  const c = summary.counts;
  const counts = [
    c.going ? `${c.going} going` : null,
    c.notGoing ? `${c.notGoing} can’t make` : null,
  ].filter(Boolean);

  // Per-day going counts (everyone sees these), tap-through to the day picker.
  const days = event.dayRsvp ? eventDays(event.startDate, event.endDate) : [];
  const byDay = goingByDay(summary.going, days);

  // The days I'm actually here (no per-day picks = here the whole week).
  const myGoingDays =
    myStatus === "going"
      ? days.filter(
          (d) => !m?.days || Object.keys(m.days).length === 0 || m.days[d] === "going",
        )
      : [];
  // Collapse the card once I've committed to going (only when there's a day grid
  // that would otherwise take up room).
  const collapsed = myStatus === "going" && days.length > 1 && !expanded;
  const daysLabel =
    myGoingDays.length === 0
      ? "Tap Change to pick your days"
      : myGoingDays.length === days.length
        ? "You’re here all week"
        : `Here ${myGoingDays
            .map((d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short" }))
            .join(", ")}`;

  return (
    <section className="space-y-3 rounded-2xl bg-card p-4 ring-1 ring-border">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-semibold leading-snug">
          {collapsed ? "You’re in for Family Fest ✅" : (title ?? "Are you coming to Family Fest?")}
        </p>
        <button onClick={() => openSheet()} className="press shrink-0 text-xs font-medium text-primary">
          Who&rsquo;s coming ›
        </button>
      </div>

      {note && !collapsed && <p className="whitespace-pre-line text-sm text-muted">{note}</p>}

      {collapsed ? (
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 text-xs text-muted">{daysLabel}</p>
          <button
            onClick={() => setExpanded(true)}
            className="press shrink-0 text-xs font-medium text-primary"
          >
            Change ›
          </button>
        </div>
      ) : (
      <>
      <AttendanceControl value={myStatus} onChange={(s) => setStatus(event.id, s)} hideMaybe />

      {days.length > 1 && (
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">
              {myStatus === "going" ? "Which days you’ll be here" : "Who’s here each day"}
            </span>
            <button onClick={() => openSheet()} className="press shrink-0 text-xs font-medium text-primary">
              Pick your days ›
            </button>
          </div>
          {/* A normal week fits across even a small phone. A longer one scrolls, with
              padding so the chips' outlines aren't clipped by the scroll box. */}
          <div
            className={`grid ${days.length > 7 ? "no-scrollbar -mx-1 grid-flow-col auto-cols-[3rem] gap-1.5 overflow-x-auto p-1" : "gap-1"}`}
            style={days.length > 7 ? undefined : { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
          >
            {days.map((day) => {
              const d = new Date(`${day}T00:00:00`);
              const count = byDay[day]?.length ?? 0;
              const on =
                myStatus === "going" &&
                (!m?.days || Object.keys(m.days).length === 0 || m.days[day] === "going");
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => openSheet(day)}
                  aria-label={`${formatDateLong(day)}${guest ? "" : ` — ${count} going`}. Tap to see who’s here.`}
                  className={`press flex flex-col items-center gap-0.5 rounded-xl py-1.5 ring-1 ${
                    on ? "bg-primary text-white ring-primary" : "bg-background text-foreground/70 ring-border"
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase opacity-80">
                    {d.toLocaleDateString(undefined, { weekday: "short" })}
                  </span>
                  <span className="text-sm font-bold leading-none">{d.getDate()}</span>
                  {/* Guests can't see attendance — hide the (always-zero) tally. */}
                  {!guest && (
                    <span
                      className={`text-[10px] font-semibold ${
                        on ? "text-white/85" : count > 0 ? "text-primary" : "text-faint"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-1 px-0.5 text-[11px] text-faint">Tap a day to see who’s coming that day.</p>
        </div>
      )}

      {guest ? (
        <button
          type="button"
          onClick={promptSignIn}
          className="press inline-flex items-center gap-1 text-xs font-medium text-muted"
        >
          🔒 Sign in to see who&rsquo;s coming
        </button>
      ) : (
        <p className="text-xs text-muted">
          {counts.length ? counts.join(" · ") : "No RSVPs yet — be the first"}
        </p>
      )}
      </>
      )}

      {open && (
        <EventSheet
          event={event}
          summary={summary}
          mine={m}
          today={today}
          onSetStatus={(s, days) => setStatus(event.id, s, days)}
          onClose={() => setOpen(false)}
          canManage={isAdmin}
          initialDay={focusDay}
        />
      )}
    </section>
  );
}
