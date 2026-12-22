// The unified Calendar screen's model: birthdays + MLR events + the viewer's house,
// flattened into one list of dated items a month grid can lay out. Pure date math
// lives here (no React); only `fetchBirthdays` touches Supabase. The month-grid
// helpers are shared with the House calendar so the two grids can't drift.
//
// ⚠️ Every date is a local ISO "YYYY-MM-DD" string and is compared as a string.
// Never hand one to `new Date()` bare — it parses as UTC and lands a day early
// in Central (see the sign-up slot incident in CLAUDE.md).

import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { stayLabel } from "@/lib/houseCalendar";
import type { ImpliedStay } from "@/lib/housePresence";
import type { HouseStay, ResortEvent } from "@/lib/types";

// ── Layers (the calendars a member can switch on and off) ────────────────────

export type CalendarLayer = "mlr" | "house" | "birthdays";
export const CALENDAR_LAYERS: readonly CalendarLayer[] = ["mlr", "house", "birthdays"];

// Stored as the HIDDEN set, so a layer added later starts out visible for
// everyone. Deliberately outside the `mlr.cache.*` prefix: this is a preference,
// not cached data, so signing out must not reset it.
const hiddenKey = (uid: string | null) => `mlr.calendar.hidden.${uid ?? "guest"}`;

export function readHiddenLayers(uid: string | null): CalendarLayer[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(hiddenKey(uid)) ?? "[]");
    return Array.isArray(raw) ? CALENDAR_LAYERS.filter((l) => raw.includes(l)) : [];
  } catch {
    return [];
  }
}

export function writeHiddenLayers(uid: string | null, hidden: CalendarLayer[]): void {
  try {
    localStorage.setItem(hiddenKey(uid), JSON.stringify(hidden));
  } catch {
    /* storage blocked — the choice just lasts for this visit */
  }
}

// ── Month grid ───────────────────────────────────────────────────────────────

export const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;
export const monthLabel = (y: number, m0: number) =>
  new Date(y, m0, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
export const lastDayOfMonth = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();

/** A flat array of ISO-day strings (or null blanks) laid out Sun→Sat for a month. */
export function monthCells(year: number, m0: number): (string | null)[] {
  const startDow = new Date(year, m0, 1).getDay();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= lastDayOfMonth(year, m0); d++) cells.push(isoOf(year, m0, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

// ── Birthdays ────────────────────────────────────────────────────────────────

export interface MemberBirthday {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** The stored "YYYY-MM-DD" birth date. */
  birthday: string;
}

/** The ISO day a birthday falls on in `year`. Feb 29 falls back to Feb 28 in a
 *  non-leap year — mirrors media-server/birthday-notifier.js. Null if unparseable. */
export function birthdayInYear(birthday: string, year: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthday.trim());
  if (!m) return null;
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return isoOf(year, mo - 1, Math.min(d, lastDayOfMonth(year, mo - 1)));
}

/** Every member with a birthday on file (members-only read, RLS). THROWS on a
 *  failed read so the SWR cache keeps the last good list instead of blanking it. */
export async function fetchBirthdays(): Promise<MemberBirthday[]> {
  const sb = supabase;
  if (!isSupabaseConfigured || !sb) return [];
  const { data, error } = await sb
    .from("profiles")
    .select("id, display_name, full_name, avatar_url, birthday")
    .not("birthday", "is", null);
  if (error) throw error;
  return (
    (data ?? []) as {
      id: string;
      display_name: string | null;
      full_name: string | null;
      avatar_url: string | null;
      birthday: string;
    }[]
  ).map((p) => ({
    id: p.id,
    name: p.display_name?.trim() || p.full_name?.trim() || "Member",
    avatarUrl: p.avatar_url,
    birthday: p.birthday,
  }));
}

// ── Items ────────────────────────────────────────────────────────────────────

interface ItemBase {
  /** Unique within one built list. */
  key: string;
  layer: CalendarLayer;
  title: string;
  /** Short label for the grid's narrow bars. */
  short: string;
  emoji: string;
  startDate: string;
  /** Always set (inclusive) — equals startDate for a single day. */
  endDate: string;
}
export type CalendarItem = ItemBase &
  (
    | { kind: "event"; event: ResortEvent }
    | { kind: "birthday"; person: MemberBirthday }
    | { kind: "stay"; stay: HouseStay }
    /** Housemates expected because they RSVP'd to a resort event — one item per
     *  event + date window, not one per person. */
    | { kind: "staying"; people: ImpliedStay[] }
  );

/** Everything touching [from, to], soonest first (longer runs before shorter). */
export function buildCalendarItems(args: {
  from: string;
  to: string;
  hidden: CalendarLayer[];
  events: ResortEvent[];
  birthdays: MemberBirthday[];
  stays: HouseStay[];
  implied: ImpliedStay[];
  houseName: string | null;
}): CalendarItem[] {
  const { from, to, hidden, events, birthdays, stays, implied, houseName } = args;
  const out: CalendarItem[] = [];

  if (!hidden.includes("mlr")) {
    for (const event of events) {
      out.push({
        key: `event:${event.id}`,
        kind: "event",
        layer: "mlr",
        title: event.title,
        short: event.title,
        emoji: event.emoji ?? "🌲",
        startDate: event.startDate,
        endDate: event.endDate ?? event.startDate, // null on a one-day event
        event,
      });
    }
  }

  if (!hidden.includes("house") && houseName) {
    for (const stay of stays) {
      out.push({
        key: `stay:${stay.id}`,
        kind: "stay",
        layer: "house",
        title: stayLabel(stay),
        short: stayLabel(stay),
        emoji: "🏡",
        startDate: stay.startDate,
        endDate: stay.endDate,
        stay,
      });
    }
    const groups = new Map<string, ImpliedStay[]>();
    for (const i of implied) {
      const k = `staying:${i.eventId}:${i.startDate}:${i.endDate}`;
      groups.set(k, [...(groups.get(k) ?? []), i]);
    }
    for (const [key, people] of groups) {
      const who = people.length === 1 ? people[0].name : `${people.length} people`;
      out.push({
        key,
        kind: "staying",
        layer: "house",
        title: `${who} at ${houseName} for ${people[0].eventTitle}`,
        short: people.length === 1 ? people[0].name.split(" ")[0] : `${people.length} coming`,
        emoji: "🏡",
        startDate: people[0].startDate,
        endDate: people[0].endDate,
        people,
      });
    }
  }

  if (!hidden.includes("birthdays")) {
    // The window can straddle New Year, so check each calendar year it touches.
    for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) {
      for (const person of birthdays) {
        const day = birthdayInYear(person.birthday, y);
        if (!day) continue;
        out.push({
          key: `birthday:${person.id}:${y}`,
          kind: "birthday",
          layer: "birthdays",
          title: `${person.name}’s birthday`,
          short: person.name.split(" ")[0],
          emoji: "🎂",
          startDate: day,
          endDate: day,
          person,
        });
      }
    }
  }

  return out
    .filter((i) => i.startDate <= to && i.endDate >= from)
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        b.endDate.localeCompare(a.endDate) ||
        CALENDAR_LAYERS.indexOf(a.layer) - CALENDAR_LAYERS.indexOf(b.layer) ||
        a.title.localeCompare(b.title),
    );
}

export interface WeekBar {
  item: CalendarItem;
  lane: number;
  /** 0–6, inclusive. */
  startCol: number;
  endCol: number;
  /** False when the item continues from / into another week or month. */
  startsHere: boolean;
  endsHere: boolean;
}

/** Lay one week's items into lanes so a multi-day item is one unbroken bar and
 *  nothing overlaps. `items` must be sorted (buildCalendarItems' order). Items
 *  that don't fit in `maxLanes` are counted per day in `overflow`. The derived
 *  "staying" rows are placed last: they echo an event that's already on the
 *  grid, so they're the first to give way when a day is crowded. */
export function layoutWeek(
  week: (string | null)[],
  items: CalendarItem[],
  maxLanes: number,
): { bars: WeekBar[]; overflow: number[] } {
  const bars: WeekBar[] = [];
  const overflow = week.map(() => 0);
  const taken: boolean[][] = Array.from({ length: maxLanes }, () => week.map(() => false));

  const isDerived = (i: CalendarItem) => i.kind === "staying";
  for (const item of [...items.filter((i) => !isDerived(i)), ...items.filter(isDerived)]) {
    const cols = week.flatMap((d, c) => (d && item.startDate <= d && d <= item.endDate ? [c] : []));
    if (cols.length === 0) continue;
    const lane = taken.findIndex((row) => cols.every((c) => !row[c]));
    if (lane === -1) {
      for (const c of cols) overflow[c]++;
      continue;
    }
    for (const c of cols) taken[lane][c] = true;
    const startCol = cols[0];
    const endCol = cols[cols.length - 1];
    bars.push({
      item,
      lane,
      startCol,
      endCol,
      startsHere: week[startCol] === item.startDate,
      endsHere: week[endCol] === item.endDate,
    });
  }
  return { bars, overflow };
}
