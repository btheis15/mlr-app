// How a fest year's PAGES are laid out: which sections show, in what order, what
// they're called and coloured, the organizers' own cards, and the tab names.
// Stored as `fest_config.layout` (migration 0230); edited in the Planner → Page.
//
// Everything is optional. Null/missing = the standard page, so a year nobody has
// customized follows whatever the code does. `parseFestLayout` is the ONLY way a
// stored value reaches the app: it drops unknown keys and validates every hex and
// link, because the column is free-form JSON.

import { hexOrNull } from "@/lib/festTheme";

export type FestSectionKey = "status" | "rsvp" | "dues" | "committee" | "anytime" | "week";
export type FestPageKey = "overview" | "dinners" | "pay" | "past";

export interface FestSectionSettings {
  hidden?: boolean;
  title?: string;
  note?: string;
  color?: string;
}
export interface FestCard {
  id: string;
  emoji?: string;
  title: string;
  body?: string;
  imageUrl?: string;
  linkUrl?: string;
  linkLabel?: string;
}
export interface FestPageSettings {
  hidden?: boolean;
  label?: string;
  title?: string;
  note?: string;
}
export interface FestLayout {
  /** Section keys and `card:<id>` entries, top to bottom. */
  order?: string[];
  sections?: Record<string, FestSectionSettings>;
  cards?: FestCard[];
  pages?: Partial<Record<FestPageKey, FestPageSettings>>;
  /** Extra look options; read through FestTheme (lib/festYears.ts mapYear). */
  style?: Record<string, unknown>;
}

export const FEST_SECTIONS: {
  key: FestSectionKey;
  label: string;
  emoji: string;
  about: string;
  /** The built-in heading, or null when the section has no heading to rename. */
  title: string | null;
  /** Whether a line of the organizers' own text can sit under the heading. */
  note: boolean;
  /** Can't be hidden during fest week and after: it carries that day's plan. */
  keepWhenLive?: boolean;
}[] = [
  { key: "status", label: "Countdown", emoji: "⏳", about: "Turns into today's plan during fest week.", title: null, note: true, keepWhenLive: true },
  { key: "rsvp", label: "Are you coming?", emoji: "🙋", about: "RSVP and who's here each day.", title: "Are you coming to Family Fest?", note: true },
  { key: "dues", label: "Pay your dues", emoji: "💸", about: "Shows in the last two months before the fest.", title: "Pay your Family Fest dues", note: true },
  { key: "committee", label: "Contact the committee", emoji: "🎉", about: "Shows during fest week.", title: "Contact the Family Fest committee", note: true },
  { key: "anytime", label: "Anytime all week", emoji: "🗺️", about: "Activities without a set day.", title: "Anytime all week", note: true },
  { key: "week", label: "The whole week", emoji: "📅", about: "Every day's events and dinners.", title: "The whole week", note: true },
];

export const FEST_PAGES: { key: FestPageKey; label: string; title: string | null; note: string | null }[] = [
  { key: "overview", label: "Overview", title: null, note: null },
  { key: "dinners", label: "Dinners", title: "Dinners", note: "This week's dinner menu, night by night." },
  { key: "pay", label: "Pay", title: "Pay", note: "Square up with the folks running the fest." },
  { key: "past", label: "Past Years", title: "Past Years", note: "Every Family Fest we’ve had, kept whole — the week, the dinners, and who ran what." },
];

export const MAX_FEST_CARDS = 12;

/** A link an organizer may put on a card: a web page, a phone/email link, or a
 *  page in this app. Anything else (javascript:, //host) is refused. */
export function safeCardLink(v: unknown): string | undefined {
  const s = typeof v === "string" ? v.trim() : "";
  if (/^https?:\/\/[^\s]+$/i.test(s) || /^(tel|mailto):[^\s]+$/i.test(s) || /^\/(?![/\\])[^\s]*$/.test(s)) return s;
  return undefined;
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const text = (v: unknown, max: number): string | undefined => {
  const s = typeof v === "string" ? v.slice(0, max) : "";
  return s.trim() ? s : undefined;
};

export function parseFestLayout(raw: unknown): FestLayout {
  const r = obj(raw);
  const cards: FestCard[] = (Array.isArray(r.cards) ? r.cards : [])
    .map(obj)
    .filter((c) => text(c.id, 60) && (text(c.title, 120) || text(c.body, 2000) || c.imageUrl))
    .slice(0, MAX_FEST_CARDS)
    .map((c) => ({
      id: String(c.id).slice(0, 60),
      emoji: text(c.emoji, 16),
      title: text(c.title, 120) ?? "",
      body: text(c.body, 2000),
      imageUrl: /^https?:\/\/[^\s]+$/i.test(String(c.imageUrl ?? "")) ? String(c.imageUrl) : undefined,
      linkUrl: safeCardLink(c.linkUrl),
      linkLabel: text(c.linkLabel, 60),
    }));
  const sections: Record<string, FestSectionSettings> = {};
  const valid = new Set<string>([...FEST_SECTIONS.map((s) => s.key), ...cards.map((c) => `card:${c.id}`)]);
  for (const [k, v] of Object.entries(obj(r.sections))) {
    if (!valid.has(k)) continue;
    const s = obj(v);
    sections[k] = {
      hidden: s.hidden === true || undefined,
      title: text(s.title, 80),
      note: text(s.note, 400),
      color: hexOrNull(s.color as string) ?? undefined,
    };
  }
  const pages: FestLayout["pages"] = {};
  for (const p of FEST_PAGES) {
    const s = obj(obj(r.pages)[p.key]);
    pages[p.key] = {
      hidden: (p.key !== "overview" && s.hidden === true) || undefined,
      label: text(s.label, 18),
      title: text(s.title, 80),
      note: text(s.note, 400),
    };
  }
  return {
    order: (Array.isArray(r.order) ? r.order : []).filter((k): k is string => typeof k === "string"),
    sections,
    cards,
    pages,
    style: obj(r.style),
  };
}

/** Every section and card, in display order. Anything the saved order doesn't
 *  mention (a section added to the app later, a new card) goes at its standard
 *  spot, so saving a layout can never lose one. */
export function orderedSections(l: FestLayout): string[] {
  const std: string[] = [...FEST_SECTIONS.map((s) => s.key as string)];
  const cards = (l.cards ?? []).map((c) => `card:${c.id}`);
  const known = new Set([...std, ...cards]);
  const out = [...new Set(l.order ?? [])].filter((k) => known.has(k));
  std.forEach((k, i) => {
    if (out.includes(k)) return;
    const prev = std.slice(0, i).reverse().find((p) => out.includes(p));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, k);
  });
  for (const c of cards) if (!out.includes(c)) out.push(c);
  return out;
}
