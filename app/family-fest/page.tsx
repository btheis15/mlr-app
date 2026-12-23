"use client";

import Link from "next/link";
import { useCanEditFest } from "@/lib/hooks";
import { FestStatus } from "@/components/FestStatus";
import { FestRsvp } from "@/components/FestRsvp";
import { FestWeek } from "@/components/FestWeek";
import { FestDuesCallout } from "@/components/FestDuesCallout";
import { FestCommitteesLink } from "@/components/FestCommitteesLink";
import { FestCover } from "@/components/FestCover";
import { FestSetupChecklist } from "@/components/FestSetupChecklist";
import { useFestContent } from "@/lib/useFestContent";
import { useFestSeason } from "@/lib/useFestSeason";
import { formatDateLong } from "@/lib/format";
import { FestCustomCard, FestHeading, FestSectionFrame } from "@/components/FestSections";
import { FEST_SECTIONS, orderedSections, type FestSectionKey } from "@/lib/festLayout";
import { hasCustomLook } from "@/lib/festTheme";

/**
 * Family Fest — one integrated view. The focal point up top is what's happening
 * *today* (events + dinner in full, via FestStatus); below is the look-ahead
 * week as an expandable accordion (FestWeek), each row expanding in place.
 * This is also why there's no "Schedule" pill in FamilyFestNav — it would
 * just show this same accordion a second time.
 *
 * The schedule, dinners, dates, name, THEME, cover photo and palette all come
 * from the shared DB (migrations 0053 + 0219) via useFestContent, so admin/
 * committee edits in the Planner show up here and on iOS alike; they fall back
 * to the in-code seed when there's no backend. Fest editors get a quiet "Edit"
 * link to the Planner, plus a set-up checklist while a new year is still taking
 * shape.
 */
export default function FamilyFestPage() {
  const { config, schedule, dinners, dues, payees, reload } = useFestContent({ realtime: true });
  const season = useFestSeason(config.startDate, config.endDate);
  // Cached edit-permission — the "Edit Family Fest" link seeds instantly instead
  // of popping in a frame or two late each visit (see useCanEditFest).
  const canEdit = useCanEditFest();

  const { layout, look } = config;
  const sections = layout.sections ?? {};
  const anytime = schedule.some((e) => e.anytime);
  const ornament = config.icons.length ? config.icons.join(" ") : hasCustomLook(look) ? "✦" : "⚜";
  // Hiding the countdown never hides what replaces it: the day's plan in fest
  // week, then the wrap-up and the "start next year" button.
  const running = Boolean(season?.isLive || season?.isWrap || season?.isConcluded);

  const renderSection = (key: string) => {
    const s = sections[key] ?? {};
    const meta = FEST_SECTIONS.find((m) => m.key === key);
    if (s.hidden && !(meta?.keepWhenLive && running)) return null;
    const frame = (children: React.ReactNode, boxed = false) => (
      <FestSectionFrame key={key} look={look} color={s.color} boxed={boxed}>
        {children}
      </FestSectionFrame>
    );
    if (key.startsWith("card:")) {
      const card = layout.cards?.find((c) => `card:${c.id}` === key);
      return card ? frame(<FestCustomCard card={card} />) : null;
    }
    switch (key as FestSectionKey) {
      case "status":
        // Countdown, then the day-of summary in fest week, then the thank-you.
        return frame(
          <FestStatus
            name={config.name}
            tagline={config.tagline}
            startDate={config.startDate}
            endDate={config.endDate}
            events={schedule}
            dinners={dinners}
            note={s.note}
            onContentSaved={reload}
          />,
          true,
        );
      case "rsvp":
        // Scoped to THIS year's synthesized event, so a new fest gets a fresh RSVP
        // instead of inheriting last year's answers.
        return frame(<FestRsvp year={config.year} title={s.title} note={s.note} />);
      case "dues":
        return frame(<FestDuesCallout title={s.title} note={s.note} tone={s.color ? "card" : "primary"} />);
      case "committee":
        return frame(<FestCommitteesLink title={s.title} note={s.note} />);
      case "anytime":
      case "week":
        // Once the fest is over the week moves to Past Years; a finished schedule
        // left on the hub made the section read as though nobody had noticed.
        if (season?.isConcluded || (key === "anytime" && !anytime)) return null;
        // The heading sits on the page, so it stays outside the section's colour.
        return (
          <div key={key} className="space-y-2">
            <FestHeading note={s.note}>
              {s.title ?? (key === "anytime" ? "🗺️ Anytime all week" : "The whole week")}
            </FestHeading>
            {frame(
              <FestWeek
                part={key as "anytime" | "week"}
                events={schedule}
                dinners={dinners}
                startDate={config.startDate}
                endDate={config.endDate}
                onContentSaved={reload}
              />,
            )}
          </div>
        );
      default:
        return null;
    }
  };

  const editPill =
    "press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card px-4 text-xs font-semibold text-primary ring-1 ring-border";

  return (
    <div className="space-y-4 pt-1">
      <header className="space-y-2 text-center">
        <FestCover alt={`${config.name} cover`} coverUrl={config.coverUrl} mode={look.cover} focus={look.coverFocus} />
        <h1 className="break-words pt-1 text-2xl font-bold leading-tight tracking-tight">{config.name}</h1>
        {/* The theme line is this YEAR's (fest_config.theme, 0219). A year that
            hasn't picked one shows just its dates. */}
        {config.theme && (
          <p className="font-display text-base font-semibold text-primary">
            <span aria-hidden>{ornament} </span>
            {config.theme}
            {!config.icons.length && <span aria-hidden> {ornament}</span>}
          </p>
        )}
        <p className="text-sm text-muted">
          {formatDateLong(config.startDate)} – {formatDateLong(config.endDate)}
        </p>
        {config.tagline && config.tagline !== config.theme && <p className="text-sm">{config.tagline}</p>}
        {canEdit && (
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/family-fest/master" className={editPill}>
              ✏️ Edit Family Fest
            </Link>
            <Link href="/family-fest/master?section=page" className={editPill}>
              🧩 Customize page
            </Link>
          </div>
        )}
      </header>

      {/* Editors only: what's still to set up for this year (hides itself once the
          year is planned, and never shows on a fest that's already over). The
          count is a plain one: a window filter would quietly ignore the setup-day
          events a fest schedules BEFORE its posted start. */}
      {canEdit && (
        <FestSetupChecklist
          config={config}
          scheduleCount={schedule.length}
          dinnerCount={dinners.length}
          duesSet={dues.some((d) => d.amount != null)}
          payeeCount={payees.length}
          concluded={Boolean(season?.isConcluded)}
        />
      )}

      {/* The organizers decide the order, names, colours and extra cards
          (Planner → Page, fest_config.layout). Unset = the standard page. */}
      {orderedSections(layout).map(renderSection)}
    </div>
  );
}
