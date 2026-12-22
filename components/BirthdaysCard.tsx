"use client";

import { useIdentity } from "@/components/IdentityProvider";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { birthdayInYear } from "@/lib/calendar";
import { useCachedResource } from "@/lib/swrCache";

const WINDOW_DAYS = 14;

interface Upcoming {
  id: string;
  name: string;
  daysUntil: number;
}

interface ProfileRow {
  id: string;
  display_name: string | null;
  full_name: string | null;
  birthday: string | null;
}

/** Days from `today` to the next occurrence of a birthday, year-agnostic (wraps
 *  to next year once this year's date has passed). Null if unparseable. */
function daysUntilBirthday(birthday: string, today: Date): number | null {
  const y = today.getFullYear();
  const todayIso = localDayKey(today);
  let next = birthdayInYear(birthday, y);
  if (next && next < todayIso) next = birthdayInYear(birthday, y + 1);
  if (!next) return null;
  const at = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
  return Math.round((at(next) - at(todayIso)) / 86_400_000);
}

/**
 * Members-only "birthdays in the next two weeks" strip. Reads
 * `profiles.birthday` (migration 0020) with a year-agnostic month/day compare
 * (local time); today's birthday(s) sort first and read "today! 🎉". Each name
 * deep-links to their contact card via the SAME `?member=` convention the
 * birthday push already uses (media-server/birthday-notifier.js →
 * components/MemberSheetHost.tsx) — a plain `<a>` (not next/link) so the
 * navigation is a real page load and MemberSheetHost's mount-time effect
 * actually fires and opens the sheet, even when tapped from Home itself (a
 * same-route query-only Next.js transition would not remount it). Null for
 * guests, and null (not an error) if the `birthday` column/table isn't
 * reachable yet or nobody's birthday falls in the window.
 *
 * Usage: `<BirthdaysCard />` — anywhere on Home, members-only (self-hides for
 * guests).
 */
/** Local-calendar YYYY-MM-DD, matching the card's local-midnight day math. */
function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function fetchUpcomingBirthdays(): Promise<Upcoming[]> {
  const sb = supabase;
  if (!isSupabaseConfigured || !sb) return [];
  const { data, error } = await sb
    .from("profiles")
    .select("id, display_name, full_name, birthday")
    .not("birthday", "is", null);
  if (error || !data) return [];
  const today = new Date();
  const rows: Upcoming[] = [];
  for (const p of data as ProfileRow[]) {
    if (!p.birthday) continue;
    const daysUntil = daysUntilBirthday(p.birthday, today);
    if (daysUntil === null || daysUntil > WINDOW_DAYS) continue;
    const name = p.display_name?.trim() || p.full_name?.trim() || "Member";
    rows.push({ id: p.id, name, daysUntil });
  }
  rows.sort((a, b) => a.daysUntil - b.daysUntil);
  return rows;
}

export function BirthdaysCard() {
  const { user, userId } = useIdentity();
  // Shared SWR cache, date-scoped (`birthdays.<uid>.<today>`, 6h TTL): a cold
  // open paints the strip instantly; the date in the key means "in 3 days"
  // can never show a day late, and the revalidate picks up profile edits.
  const { data: upcoming } = useCachedResource<Upcoming[]>(
    user && userId ? `birthdays.${userId}.${localDayKey(new Date())}` : null,
    [],
    fetchUpcomingBirthdays,
    { persist: "local", ttlMs: 6 * 60 * 60 * 1000 },
  );

  if (!user || !upcoming.length) return null;

  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-border">
      <p className="text-sm font-semibold">🎂 Upcoming Birthdays</p>
      <div className="mt-2 space-y-1">
        {upcoming.map((p) => (
          <a
            key={p.id}
            href={`/?member=${p.id}`}
            className="press -mx-1 flex items-center justify-between gap-2 rounded-lg px-1 py-1"
          >
            <span className="truncate text-sm">{p.name}</span>
            <span
              className={`shrink-0 text-xs ${p.daysUntil === 0 ? "font-semibold text-primary" : "text-foreground/60"}`}
            >
              {p.daysUntil === 0 ? "today! 🎉" : p.daysUntil === 1 ? "tomorrow" : `in ${p.daysUntil} days`}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
