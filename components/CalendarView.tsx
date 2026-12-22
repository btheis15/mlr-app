"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { HouseStay } from "@/lib/types";
import {
  CALENDAR_LAYERS,
  WEEKDAYS,
  buildCalendarItems,
  fetchBirthdays,
  isoOf,
  lastDayOfMonth,
  layoutWeek,
  monthCells,
  monthLabel,
  readHiddenLayers,
  writeHiddenLayers,
  type CalendarItem,
  type CalendarLayer,
  type MemberBirthday,
} from "@/lib/calendar";
import { EMPTY_SUMMARY, effectiveStatus } from "@/lib/events";
import { useEventHosting } from "@/lib/eventHosts";
import { formatDateLong, formatDateRange, plural } from "@/lib/format";
import { useEvents, useHouseCalendar, useImpliedStays, useResolvedHouse } from "@/lib/hooks";
import { useCachedResource } from "@/lib/swrCache";
import { useDemoDate } from "@/lib/DemoDateProvider";
import { EventComposer } from "@/components/EventComposer";
import { EventSheet } from "@/components/EventSheet";
import { useGuest } from "@/components/Guard";
import { DayDetails, formatDayTitle } from "@/components/HouseCalendar";
import { HouseStayComposer } from "@/components/HouseStayComposer";
import { HouseStaySheet } from "@/components/HouseStaySheet";
import { useIdentity } from "@/components/IdentityProvider";
import { MemberSheet } from "@/components/MemberSheet";
import { SegmentedControl } from "@/components/SegmentedControl";
import { SkeletonList } from "@/components/Skeleton";

// The Calendar screen: a labeled month grid, the picked day's items right under
// it (like Apple Calendar — tap from day to day, nothing to close), then a list of
// what's on that month. A Month / List switch swaps the grid for one long list of
// everything coming up (Month is always the default). Drawn from up to three calendars the member can switch on and off. It owns no
// data of its own — events, stays and birthdays come from the same hooks the
// Events page, House calendar and Home use, and every tap opens the existing
// sheet for that thing.

// Two, so the month and the picked day fit on one phone screen together.
const MAX_LANES = 2;
// Same hues as the House calendar's dots (house = green, resort = orange).
const LAYER_COLOR: Record<CalendarLayer, { solid: string; soft: string }> = {
  mlr: { solid: "bg-accent text-white", soft: "bg-accent/12 text-accent" },
  house: { solid: "bg-primary text-white", soft: "bg-primary/12 text-primary" },
  birthdays: { solid: "bg-dusk text-white", soft: "bg-dusk/12 text-dusk" },
};

type StayComposer = { mode: "new"; date?: string } | { mode: "edit"; stay: HouseStay };
type Open =
  | { kind: "event"; id: string }
  | { kind: "stay"; id: string }
  | { kind: "person"; person: MemberBirthday }
  | { kind: "stayComposer"; composer: StayComposer }
  | { kind: "eventComposer"; eventId: string | null };

export function CalendarView() {
  const { today } = useDemoDate();
  const { user, userId, isAdmin, previewAsId, effectiveUserId } = useIdentity();
  const { guest, signedIn, resolving, awaitingVerification, promptSignIn } = useGuest();

  const events = useEvents({ realtime: true });
  const { house: resolvedHouse } = useResolvedHouse(null);
  const house = signedIn ? resolvedHouse : null;
  const { stays, canWrite, addStay, editStay, removeStay } = useHouseCalendar(house?.id ?? null);
  const implied = useImpliedStays({ houseId: house?.id ?? null, events, stays, today });
  const birthdayKey =
    signedIn && userId ? (previewAsId ? `calendarBirthdays.preview.${previewAsId}` : `calendarBirthdays.${userId}`) : null;
  const { data: birthdays } = useCachedResource<MemberBirthday[]>(birthdayKey, [], fetchBirthdays, {
    persist: previewAsId ? undefined : "local",
  });
  const hosting = useEventHosting(
    events.events,
    (e) => isAdmin || (!!effectiveUserId && e.createdBy === effectiveUserId),
  );

  // Which calendars are switched off. Remembered per member on this device; a
  // "View as" preview starts from everything-on and never saves.
  // (`user` is null in an admin's guest preview while `userId` is still theirs.)
  const prefsUid = user ? userId : null;
  const [hidden, setHidden] = useState<CalendarLayer[]>([]);
  useEffect(() => {
    setHidden(previewAsId ? [] : readHiddenLayers(prefsUid));
  }, [prefsUid, previewAsId]);
  const toggle = (layer: CalendarLayer) => {
    const next = hidden.includes(layer) ? hidden.filter((l) => l !== layer) : [...hidden, layer];
    setHidden(next);
    if (!previewAsId) writeHiddenLayers(prefsUid, next);
  };
  const layers = CALENDAR_LAYERS.filter((l) => (l === "house" ? !!house : l === "birthdays" ? signedIn : true));
  const layerLabel: Record<CalendarLayer, string> = {
    mlr: "MLR events",
    house: house?.name ?? "House",
    birthdays: "Birthdays",
  };

  const [open, setOpen] = useState<Open | null>(null);
  const closeSheet = () => setOpen(null);
  // Not remembered: the screen always opens on the month.
  const [mode, setMode] = useState<"month" | "list">("month");
  const [month, setMonth] = useState<{ y: number; m0: number } | null>(null);
  // The day whose items show under the month. Until one is tapped it's today, or
  // nothing when looking at another month.
  const [picked, setPicked] = useState<string | null>(null);
  const gridRef = useRef<HTMLElement>(null);
  const dayRef = useRef<HTMLElement>(null);
  const view = month ?? (today ? { y: +today.slice(0, 4), m0: +today.slice(5, 7) - 1 } : null);

  const items = useMemo(() => {
    if (!view) return [];
    return buildCalendarItems({
      from: isoOf(view.y, view.m0, 1),
      to: isoOf(view.y, view.m0, lastDayOfMonth(view.y, view.m0)),
      hidden,
      events: events.events,
      birthdays,
      stays,
      implied,
      houseName: house?.name ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.y, view?.m0, hidden, events.events, birthdays, stays, implied, house?.name]);

  // List mode: everything from today on, by month. Birthdays repeat forever, so
  // each person's shows once (their next one); events run as far out as they go.
  const upcoming = useMemo(() => {
    if (mode !== "list" || !today) return [];
    const nextYear = `${+today.slice(0, 4) + 1}${today.slice(4)}`;
    const lastDate = [...events.events, ...stays].reduce((max, e) => {
      const end = e.endDate ?? e.startDate;
      return end > max ? end : max;
    }, nextYear);
    const groups: { key: string; label: string; items: CalendarItem[] }[] = [];
    for (const item of buildCalendarItems({
      from: today,
      to: lastDate,
      hidden,
      events: events.events,
      birthdays,
      stays,
      implied,
      houseName: house?.name ?? null,
    })) {
      if (item.kind === "birthday" && item.startDate >= nextYear) continue;
      // Something already under way belongs with this month, not the one it began in.
      const key = (item.startDate < today ? today : item.startDate).slice(0, 7);
      if (groups[groups.length - 1]?.key !== key) {
        groups.push({ key, label: monthLabel(+key.slice(0, 4), +key.slice(5) - 1), items: [] });
      }
      groups[groups.length - 1].items.push(item);
    }
    return groups;
  }, [mode, today, hidden, events.events, birthdays, stays, implied, house?.name]);

  // "Today" is only known after mount (SSR-safe), and until then neither is the month.
  if (!today || !view) return <SkeletonList />;

  const cells = monthCells(view.y, view.m0);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const monthKey = isoOf(view.y, view.m0, 1).slice(0, 7);
  const isThisMonth = today.startsWith(monthKey);
  const shiftMonth = (delta: number) => {
    const d = new Date(view.y, view.m0 + delta, 1);
    setMonth({ y: d.getFullYear(), m0: d.getMonth() });
    setPicked(null);
  };
  const day = mode === "list" ? null : (picked ?? (isThisMonth ? today : null));
  const pickDay = (iso: string) => {
    setPicked(iso);
    // Once the day has rendered: if it's mostly off screen, bring the month to
    // the top so both are in view together.
    requestAnimationFrame(() => {
      const scroller = document.getElementById("app-scroll");
      if (!scroller || !gridRef.current || !dayRef.current) return;
      const top = scroller.getBoundingClientRect().top;
      const dayTop = dayRef.current.getBoundingClientRect().top;
      const gridTop = gridRef.current.getBoundingClientRect().top;
      if (dayTop >= top && dayTop <= window.innerHeight - 260) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scroller.scrollBy({ top: gridTop - top - 8, behavior: calm ? "auto" : "smooth" });
    });
  };
  // This month's list leads with what's still to come; other months list in full.
  const agenda = isThisMonth ? items.filter((i) => i.endDate >= today) : items;
  const onDay = (day: string) => items.filter((i) => i.startDate <= day && day <= i.endDate);

  const declined = (item: CalendarItem) => {
    if (item.kind !== "event") return false;
    const mine = events.mine[item.event.id];
    return !!mine && effectiveStatus(mine.status, mine.days) === "not_going";
  };
  const openItem = (item: CalendarItem) => {
    if (item.kind === "event") setOpen({ kind: "event", id: item.event.id });
    else if (item.kind === "stay") setOpen({ kind: "stay", id: item.stay.id });
    else if (item.kind === "birthday") setOpen({ kind: "person", person: item.person });
    else if (mode === "list") setOpen({ kind: "event", id: item.people[0].eventId });
    else {
      // "N people at the house": show the first day of it in this view, which lists who.
      const from = isThisMonth ? today : isoOf(view.y, view.m0, 1);
      pickDay(item.startDate > from ? item.startDate : from);
    }
  };

  const showHouse = !!house && !hidden.includes("house");
  const openEvent = open?.kind === "event" ? events.events.find((e) => e.id === open.id) : undefined;
  const openStay = open?.kind === "stay" ? stays.find((s) => s.id === open.id) : undefined;
  const dayItems = day ? onDay(day) : [];

  const allOff = layers.every((l) => hidden.includes(l));
  const itemList = (list: CalendarItem[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">
      {list.map((item) => (
        <li key={item.key}>
          <button onClick={() => openItem(item)} className="press flex w-full items-center gap-3 p-3 text-left">
            <span
              aria-hidden
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${LAYER_COLOR[item.layer].soft}`}
            >
              {item.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{item.title}</span>
              <span className="block truncate text-xs text-muted">
                {`${formatDateRange(item.startDate, item.endDate)} · ${layerLabel[item.layer]}${declined(item) ? " · You can’t make it" : ""}`}
              </span>
            </span>
            <span className="shrink-0 text-lg leading-none text-foreground/30" aria-hidden>
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-4">
      <SegmentedControl
        segments={[
          { value: "month", label: "Month" },
          { value: "list", label: "List" },
        ]}
        value={mode}
        onChange={setMode}
        className="w-full [&>button]:min-h-10 [&>button]:flex-1"
      />

      {/* ── Which calendars to show ─────────────────────────────────────────── */}
      <div role="group" aria-label="Calendars to show" className="flex flex-wrap gap-1.5">
        {layers.map((layer) => {
          const on = !hidden.includes(layer);
          return (
            <button
              key={layer}
              onClick={() => toggle(layer)}
              aria-pressed={on}
              className={`press inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[0.8rem] font-semibold ${
                on ? LAYER_COLOR[layer].solid : "bg-card text-muted ring-1 ring-border"
              }`}
            >
              <span aria-hidden className="w-3.5 text-center">
                {on ? "✓" : "+"}
              </span>
              {layerLabel[layer]}
            </button>
          );
        })}
      </div>

      {guest && !resolving && (
        <p className="px-0.5 text-sm text-muted">
          {awaitingVerification ? (
            "Birthdays and your house calendar show up here once an admin approves your account."
          ) : (
            <button onClick={promptSignIn} className="press text-left font-semibold text-primary">
              Sign in to add birthdays and your house calendar ›
            </button>
          )}
        </p>
      )}

      {/* ── Month grid ──────────────────────────────────────────────────────── */}
      {mode === "month" && (
      <section ref={gridRef} className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
        <div className="flex items-center justify-between p-1.5">
          <button
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="press flex h-11 w-11 items-center justify-center rounded-full text-xl text-muted hover:bg-foreground/5"
          >
            ‹
          </button>
          <div className="flex items-center gap-2">
            <h2 aria-live="polite" className="text-base font-bold">
              {monthLabel(view.y, view.m0)}
            </h2>
            {!isThisMonth && (
              <button
                onClick={() => {
                  setMonth(null);
                  setPicked(null);
                }}
                className="press min-h-9 rounded-full bg-primary/10 px-3 text-xs font-semibold text-primary"
              >
                Today
              </button>
            )}
          </div>
          <button
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="press flex h-11 w-11 items-center justify-center rounded-full text-xl text-muted hover:bg-foreground/5"
          >
            ›
          </button>
        </div>

        <div aria-hidden className="grid grid-cols-7">
          {WEEKDAYS.map((d, i) => (
            <div key={i} className="pb-1 text-center text-[0.65rem] font-semibold text-faint">
              {d}
            </div>
          ))}
        </div>

        {weeks.map((week, w) => {
          const { bars, overflow } = layoutWeek(week, items, MAX_LANES);
          return (
            <div key={w} className="relative border-t border-border">
              {/* The day cells are the tap targets; the bars above them are
                  decoration (pointer-events-none), so a thumb can't miss. */}
              <div className="grid grid-cols-7">
                {week.map((iso, c) => {
                  if (!iso) return <div key={c} className="h-[3.7rem] bg-background/60" />;
                  const count = onDay(iso).length;
                  return (
                    <button
                      key={c}
                      onClick={() => pickDay(iso)}
                      aria-pressed={iso === day}
                      aria-current={iso === today ? "date" : undefined}
                      aria-label={`${formatDateLong(iso)}, ${count ? `${count} ${plural(count, "item")}` : "nothing on"}`}
                      className={`press relative flex h-[3.7rem] flex-col items-center pt-0.5 ${iso === day ? "bg-primary/8" : ""}`}
                    >
                      <span
                        className={`flex h-[1.4rem] w-[1.4rem] items-center justify-center rounded-full text-xs ${
                          iso === day
                            ? `font-bold text-white ${iso === today ? "bg-primary" : "bg-foreground"}`
                            : iso === today
                              ? "font-bold text-primary ring-1 ring-primary"
                              : ""
                        }`}
                      >
                        {+iso.slice(8, 10)}
                      </span>
                      {overflow[c] > 0 && iso !== day && (
                        <span className="absolute right-px top-0 text-[0.55rem] font-semibold leading-4 text-muted">
                          +{overflow[c]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div aria-hidden className="pointer-events-none absolute inset-0">
                {bars.map((b) => (
                  <span
                    key={b.item.key}
                    style={{
                      left: `calc(${(b.startCol / 7) * 100}% + ${b.startsHere ? 1 : 0}px)`,
                      width: `calc(${((b.endCol - b.startCol + 1) / 7) * 100}% - ${(b.startsHere ? 1 : 0) + (b.endsHere ? 1 : 0)}px)`,
                      top: `${1.65 + b.lane * 0.98}rem`,
                    }}
                    className={`absolute h-[0.88rem] overflow-hidden whitespace-nowrap px-1 text-[0.6rem] font-semibold leading-[0.88rem] ${
                      b.startsHere ? "rounded-l" : ""
                    } ${b.endsHere ? "rounded-r" : ""} ${
                      declined(b.item) ? LAYER_COLOR[b.item.layer].soft : LAYER_COLOR[b.item.layer].solid
                    }`}
                  >
                    {b.item.short}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </section>
      )}

      {/* ── The picked day ──────────────────────────────────────────────────── */}
      {day && (
        <section ref={dayRef} className="min-h-32 space-y-3">
          <h2 aria-live="polite" className="px-0.5 text-base font-bold">
            {`${day === today ? "Today · " : ""}${formatDayTitle(day)}`}
          </h2>
          {events.loading ? (
            <SkeletonList />
          ) : (
            <DayDetails
              day={day}
              events={dayItems.flatMap((i) => (i.kind === "event" ? [i.event] : []))}
              birthdays={dayItems.flatMap((i) => (i.kind === "birthday" ? [i.person] : []))}
              stays={dayItems.flatMap((i) => (i.kind === "stay" ? [i.stay] : []))}
              implied={implied}
              showHouse={showHouse}
              today={today}
              onOpenEvent={(id) => setOpen({ kind: "event", id })}
              onOpenStay={(id) => setOpen({ kind: "stay", id })}
              onOpenBirthday={(person) => setOpen({ kind: "person", person })}
            />
          )}
        </section>
      )}

      {/* ── Add (on the picked day) ─────────────────────────────────────────── */}
      {canWrite && signedIn && (
        <div className="flex gap-2">
          {house && (
            <button
              onClick={() => setOpen({ kind: "stayComposer", composer: { mode: "new", date: day ?? undefined } })}
              className="press flex-1 rounded-2xl bg-primary/10 py-3 text-sm font-semibold text-primary ring-1 ring-primary/20"
            >
              + Add my stay
            </button>
          )}
          <button
            onClick={() => setOpen({ kind: "eventComposer", eventId: null })}
            className="press flex-1 rounded-2xl bg-accent/10 py-3 text-sm font-semibold text-accent ring-1 ring-accent/20"
          >
            + New MLR event
          </button>
        </div>
      )}

      {/* ── Everything coming up (List) ─────────────────────────────────────── */}
      {mode === "list" &&
        (events.loading ? (
          <SkeletonList />
        ) : upcoming.length === 0 ? (
          <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted ring-1 ring-border">
            {allOff ? "All your calendars are off. Tap one above to turn it back on." : "Nothing coming up yet."}
          </p>
        ) : (
          upcoming.map((g) => (
            <section key={g.key} className="space-y-2">
              <h2 className="px-0.5 text-base font-bold">{g.label}</h2>
              {itemList(g.items)}
            </section>
          ))
        ))}

      {/* ── List for the month ──────────────────────────────────────────────── */}
      {mode === "month" && (
      <section className="space-y-2">
        <h2 className="px-0.5 text-sm font-bold">
          {isThisMonth ? "Coming up this month" : monthLabel(view.y, view.m0)}
        </h2>
        {events.loading ? (
          <SkeletonList />
        ) : agenda.length === 0 ? (
          <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted ring-1 ring-border">
            {allOff
              ? "All your calendars are off. Tap one above to turn it back on."
              : isThisMonth
                ? "Nothing else this month."
                : "Nothing on the calendar this month."}
          </p>
        ) : (
          itemList(agenda)
        )}
      </section>
      )}

      {/* ── Sheets ──────────────────────────────────────────────────────────── */}
      {openEvent && (
        <EventSheet
          event={openEvent}
          summary={events.summaries[openEvent.id] ?? EMPTY_SUMMARY}
          mine={events.mine[openEvent.id] ?? null}
          today={today}
          onSetStatus={(s, days) => events.setStatus(openEvent.id, s, days)}
          onClose={closeSheet}
          canManage={hosting.permFor(openEvent.id).canManage}
          canDelete={hosting.permFor(openEvent.id).canDelete}
          hosts={hosting.hosts.get(openEvent.id) ?? []}
          onEdit={
            hosting.permFor(openEvent.id).canManage && openEvent.persisted
              ? () => setOpen({ kind: "eventComposer", eventId: openEvent.id })
              : undefined
          }
          onChanged={() => {
            void events.reload();
            hosting.reload();
          }}
        />
      )}

      {openStay && (
        <HouseStaySheet
          stay={openStay}
          today={today}
          canEdit={isAdmin || (!!effectiveUserId && openStay.createdBy === effectiveUserId)}
          onEdit={() => setOpen({ kind: "stayComposer", composer: { mode: "edit", stay: openStay } })}
          onDelete={() => removeStay(openStay.id)}
          onClose={closeSheet}
        />
      )}

      {open?.kind === "person" && (
        <MemberSheet
          id={open.person.id}
          name={open.person.name}
          avatarUrl={open.person.avatarUrl}
          onClose={closeSheet}
        />
      )}

      {open?.kind === "stayComposer" && house && (
        <HouseStayComposer
          houseName={house.name}
          memberName={user?.name ?? "You"}
          stay={open.composer.mode === "edit" ? open.composer.stay : null}
          initialDate={open.composer.mode === "new" ? open.composer.date : undefined}
          onSave={(input) =>
            open.composer.mode === "edit" ? editStay(open.composer.stay.id, input) : addStay(input)
          }
          onClose={closeSheet}
        />
      )}

      {open?.kind === "eventComposer" && (
        <EventComposer
          event={events.events.find((e) => e.id === open.eventId) ?? null}
          initialDate={day ?? undefined}
          onClose={closeSheet}
          onSaved={() => void events.reload()}
        />
      )}
    </div>
  );
}
