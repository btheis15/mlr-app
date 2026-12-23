import { FamilyFestNav } from "@/components/FamilyFestNav";
import { FestSectionTheme } from "@/components/FestSectionTheme";
import { FEST_FONT_CLASS } from "./fonts";

/**
 * Family Fest is a built-in SECTION of the resort app. This layout gives the
 * whole /family-fest/* subtree its own parchment/Renaissance look (the scoped
 * `.ff-section` theme + Cinzel) and its own sticky sub-nav (FamilyFestNav:
 * Overview · Schedule · Dinners · Photos · Pay) so every fest page carries the
 * same wayfinding. The nav hides itself on the editor surfaces
 * (/family-fest/planner, /family-fest/master) — see FamilyFestNav.
 *
 * Since migration 0219 the palette/background/font are per-YEAR data layered on
 * top by `FestSectionTheme`, so a fest editor can restyle the section from the
 * Planner. Everything unset falls through to the `.ff-section` CSS below, which
 * remains the default look — so this file needs no per-year knowledge beyond
 * loading the fonts a year might choose.
 */
export default function FamilyFestLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <FestSectionTheme
      className={`ff-section ${FEST_FONT_CLASS} -mx-4 min-h-[70vh] px-4 pt-2 pb-6`}
    >
      <FamilyFestNav />
      {children}
    </FestSectionTheme>
  );
}
