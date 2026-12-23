import { formatTime } from "@/lib/format";
import type { Dinner } from "@/lib/types";

/** Whether an organizer has actually filled this in ("TBD" is the placeholder the
 *  content layer uses for an empty column). */
export const isSet = (v: string | null | undefined): boolean => Boolean(v?.trim()) && v!.trim().toUpperCase() !== "TBD";

/** A dinner nobody has touched beyond its name: no menu, time, chef or crew. */
export const isDinnerPlanned = (d: Dinner): boolean =>
  isSet(d.menu) || isSet(d.time) || isSet(d.chef.name) || d.houses.length > 0;

/** "Sunday Dinner" already says dinner; "Fish Fry" doesn't. */
export const dinnerLabel = (title: string): string => (/dinner/i.test(title) ? title : `Dinner · ${title}`);

export const timeOrTbd = (t: string): string => (isSet(t) ? formatTime(t) : "Time TBD");
