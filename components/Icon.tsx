import type { ReactNode } from "react";

/**
 * The app's hand-rolled inline-SVG icon set — lucide-style line icons (24×24
 * grid, stroked with `currentColor`, no fill, rounded caps/joins) written by
 * hand so there's no icon dependency or CDN fetch. Icons inherit the text
 * color of their parent (e.g. `text-primary`, `text-fest`, `text-lake`), so
 * tint them the same way you'd tint text. Decorative by default
 * (`aria-hidden`) — pair with visible text or an aria-label on the control.
 *
 * Add new icons here (keep paths simple — they render at 20–26px).
 */

export type IconName =
  | "home"
  | "feed"
  | "fest"
  | "bell"
  | "person"
  | "people"
  | "calendar"
  | "month"
  | "cabin"
  | "hand"
  | "pin"
  | "users"
  | "sparkle"
  | "gear"
  | "images"
  | "question"
  | "back"
  | "down"
  | "send"
  | "plus"
  | "close"
  | "check"
  | "more"
  | "reply"
  | "copy"
  | "edit"
  | "trash"
  | "file"
  | "smile"
  | "comment"
  | "share"
  | "camera"
  | "filter"
  | "flag"
  | "search"
  | "bell-off"
  | "chevron";

const PATHS: Record<IconName, ReactNode> = {
  // A house: roof, walls, arched door.
  home: (
    <>
      <path d="M3 10.4 12 3l9 7.4" />
      <path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" />
      <path d="M9.5 21v-5.5a2.5 2.5 0 0 1 5 0V21" />
    </>
  ),
  // Two overlapping chat bubbles (the conversations list).
  feed: (
    <>
      <path d="M15 9.5a2 2 0 0 1-2 2H6.5L3 14.5V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
      <path d="M18.5 8.5h.5a2 2 0 0 1 2 2V21l-3.5-3.5H11a2 2 0 0 1-2-2V15" />
    </>
  ),
  // Family Fest — an A-frame tent with open door flaps (not crossed swords).
  fest: (
    <>
      <path d="M12 3.5 2.5 20.5" />
      <path d="m12 3.5 9.5 17" />
      <path d="M2 20.5h20" />
      <path d="M8.2 20.5 12 13.5l3.8 7" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 5.5 2 7 2 7H4s2-1.5 2-7" />
      <path d="M10.2 20a2 2 0 0 0 3.6 0" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="7.8" r="3.4" />
      <path d="M5.2 20.5c.9-3.6 3.6-5.6 6.8-5.6s5.9 2 6.8 5.6" />
    </>
  ),
  // Two people — one in front, one peeking behind.
  people: (
    <>
      <circle cx="9" cy="8" r="3.3" />
      <path d="M3.2 20.3c.7-3.3 2.9-5.2 5.8-5.2s5.1 1.9 5.8 5.2" />
      <path d="M15.4 4.9a3.3 3.3 0 0 1 0 6.2" />
      <path d="M17.6 15.4c1.8.8 3 2.5 3.4 4.9" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="4.8" width="17" height="16.2" rx="2.4" />
      <path d="M3.5 9.6h17" />
      <path d="M8.2 2.8v4" />
      <path d="M15.8 2.8v4" />
    </>
  ),
  // A month page with its days marked (the Calendar tile, next to Events' plain page).
  month: (
    <>
      <rect x="3.5" y="4.8" width="17" height="16.2" rx="2.4" />
      <path d="M3.5 9.6h17" />
      <path d="M8.2 2.8v4" />
      <path d="M15.8 2.8v4" />
      <path d="M8 13.2h.01M12 13.2h.01M16 13.2h.01M8 17.2h.01M12 17.2h.01M16 17.2h.01" />
    </>
  ),
  // Stacked photos — a framed picture (mountain + sun) with a second frame
  // peeking behind it. The shared Drop Box glyph.
  images: (
    <>
      <rect x="7" y="3.2" width="14" height="11" rx="2.2" />
      <circle cx="11.2" cy="7.4" r="1.3" />
      <path d="M21 11.3 17 8l-6 5" />
      <path d="M17 14.2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h1" />
    </>
  ),
  // A log cabin: same silhouette family as `home` but with a squared door and
  // a horizontal log line so the two stay distinguishable side by side.
  cabin: (
    <>
      <path d="M2.8 10.8 12 3.6l9.2 7.2" />
      <path d="M5 9.2V21h14V9.2" />
      <path d="M5 13.4h14" />
      <path d="M10 21v-4.6h4V21" />
    </>
  ),
  // An open, raised hand (lend a hand / helping).
  hand: (
    <>
      <path d="M17.8 11V6a1.8 1.8 0 0 0-3.6 0v5" />
      <path d="M14.2 10V4.3a1.8 1.8 0 0 0-3.6 0V10" />
      <path d="M10.6 10.5V6a1.8 1.8 0 0 0-3.6 0v8" />
      <path d="M17.8 8.2a1.8 1.8 0 1 1 3.6 0v5.6a7.2 7.2 0 0 1-7.2 7.2h-1.8c-2.5 0-4-.8-5.4-2.1l-3.2-3.3a1.8 1.8 0 0 1 2.5-2.5L7 14" />
    </>
  ),
  // Map pin.
  pin: (
    <>
      <path d="M12 21.5c4.7-4 7-7.7 7-11a7 7 0 0 0-14 0c0 3.3 2.3 7 7 11z" />
      <circle cx="12" cy="10.2" r="2.7" />
    </>
  ),
  // Two people side by side (committees / groups).
  users: (
    <>
      <circle cx="8.2" cy="7.8" r="3.1" />
      <path d="M2.6 20c.8-3.2 2.9-5 5.6-5s4.8 1.8 5.6 5" />
      <circle cx="16.8" cy="9.2" r="2.5" />
      <path d="M14.9 15.4c.6-.3 1.2-.4 1.9-.4 2.4 0 4.2 1.6 4.8 4.5" />
    </>
  ),
  // A four-point spark with a smaller companion.
  sparkle: (
    <>
      <path d="m12 4.5 1.7 4.6 4.6 1.7-4.6 1.7L12 17.1l-1.7-4.6-4.6-1.7 4.6-1.7z" />
      <path d="m18.6 15.7.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" />
    </>
  ),
  // A cog: hub + ring + eight teeth.
  gear: (
    <>
      <circle cx="12" cy="12" r="3.1" />
      <circle cx="12" cy="12" r="6.6" />
      <path d="M12 2.6v2.8" />
      <path d="M12 18.6v2.8" />
      <path d="M2.6 12h2.8" />
      <path d="M18.6 12h2.8" />
      <path d="m5.4 5.4 2 2" />
      <path d="m16.6 16.6 2 2" />
      <path d="m18.6 5.4-2 2" />
      <path d="m7.4 16.6-2 2" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.1a2.9 2.9 0 0 1 5.6.9c0 1.9-2.8 2.4-2.8 3.6" />
      <path d="M12 17.2h.01" />
    </>
  ),
  // Feed + chat controls.
  back: (
    <>
      <path d="m15 4.5-7.5 7.5 7.5 7.5" />
    </>
  ),
  down: (
    <>
      <path d="M12 5v14" />
      <path d="m6 13 6 6 6-6" />
    </>
  ),
  send: (
    <>
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </>
  ),
  check: (
    <>
      <path d="m5 12.5 4.5 4.500L19 7.5" />
    </>
  ),
  more: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h.01" />
      <path d="M12 12h.01" />
      <path d="M16 12h.01" />
    </>
  ),
  reply: (
    <>
      <path d="M9 7 4 12l5 5" />
      <path d="M4 12h10a6 6 0 0 1 6 6v1" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="12" rx="2" />
      <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v.5" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4.500h6V7" />
      <path d="m6 7 1 13.500h10L18 7" />
      <path d="M10 11v5.5" />
      <path d="M14 11v5.5" />
    </>
  ),
  file: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </>
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14a4.2 4.2 0 0 0 7 0" />
      <path d="M9 9.500h.01" />
      <path d="M15 9.500h.01" />
    </>
  ),
  comment: (
    <>
      <path d="M20.5 11.500a8 8 0 0 1-8.5 7.8 9.5 9.5 0 0 1-3.5-.700L4 20l1.2-3.800A7.5 7.5 0 0 1 3.5 11.5 8 8 0 0 1 12 3.700a8 8 0 0 1 8.5 7.800Z" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V3" />
      <path d="m7.5 7 4.5-4 4.5 4" />
      <path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l1.8-3h6.400L17 8h3a1.5 1.5 0 0 1 1.5 1.500V18a1.5 1.5 0 0 1-1.5 1.500H4A1.5 1.5 0 0 1 2.5 18V9.500A1.5 1.5 0 0 1 4 8Z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </>
  ),
  filter: (
    <>
      <path d="M4 7h16" />
      <path d="M7 12h10" />
      <path d="M10 17h4" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4.500c4-2 7 2 13 0v9c-6 2-9-2-13 0" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  "bell-off": (
    <>
      <path d="M8 5.500A6 6 0 0 1 18 9c0 2.5.4 4.2.9 5.3" />
      <path d="M6.3 8C6 13.8 4 16 4 16h12" />
      <path d="M10.2 20a2 2 0 0 0 3.6 0" />
      <path d="m3.5 3.5 17 17" />
    </>
  ),
  chevron: (
    <>
      <path d="m9 5 7 7-7 7" />
    </>
  ),
};

export function Icon({
  name,
  size = 24,
  strokeWidth = 1.8,
  className,
}: {
  name: IconName;
  size?: number;
  /** Bump (e.g. 2.4) for an active/bold state. */
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
