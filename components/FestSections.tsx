"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { LinkedText } from "@/components/LinkedText";
import { mediaSrc } from "@/lib/mediaToken";
import { sectionColorStyle, type FestTheme } from "@/lib/festTheme";
import type { FestCard } from "@/lib/festLayout";

/** Paints one hub section its own colour (Planner → Page). `empty:hidden` so a
 *  section with nothing to say doesn't leave a gap in the page. */
export function FestSectionFrame({
  look,
  color,
  boxed = false,
  children,
}: {
  look: FestTheme;
  color?: string;
  /** For a section that isn't a card itself: give the colour something to fill. */
  boxed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`empty:hidden ${boxed && color ? "rounded-2xl bg-card p-3 ring-1 ring-border" : ""}`}
      style={sectionColorStyle(look, color)}
    >
      {children}
    </div>
  );
}

/** A section's heading, in this year's heading font and colour. */
export function FestHeading({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="px-1 pt-1">
      <h2 className="ff-h text-lg font-semibold leading-snug">{children}</h2>
      {note && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{note}</p>}
    </div>
  );
}

/** One of the organizers' own cards. */
export function FestCustomCard({ card }: { card: FestCard }) {
  const label = card.linkLabel?.trim() || "Open";
  const button = "press inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-white";
  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
      {card.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaSrc(card.imageUrl)} alt="" className="block max-h-[28rem] w-full object-contain" />
      )}
      {(card.title || card.body || card.linkUrl) && (
        <div className="space-y-2 p-4">
          {(card.title || card.emoji) && (
            <h2 className="flex items-start gap-2 text-base font-semibold leading-snug">
              {card.emoji && <span aria-hidden>{card.emoji}</span>}
              <span className="min-w-0 break-words">{card.title}</span>
            </h2>
          )}
          {card.body && (
            <p
              // Links take the card's own text colour: the app's lake blue vanishes on a dark card.
              style={{ "--color-lake": "currentcolor" } as CSSProperties}
              className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground/85"
            >
              <LinkedText text={card.body} />
            </p>
          )}
          {card.linkUrl &&
            (card.linkUrl.startsWith("/") ? (
              <Link href={card.linkUrl} className={button}>
                {label}
              </Link>
            ) : (
              <a
                href={card.linkUrl}
                className={button}
                {...(/^https?:/i.test(card.linkUrl) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {label}
              </a>
            ))}
        </div>
      )}
    </section>
  );
}
