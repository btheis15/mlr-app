// Snow at the resort: how deep it is right now, and how much has fallen this
// season. Both come from Open-Meteo (no key). They are model ESTIMATES for the
// area, not a ruler in the yard, so they're only ever shown in whole inches.
const PLACE = "latitude=45.53492&longitude=-89.69830&timezone=America%2FChicago";
const RECENT_DAYS = 14;

export interface SnowSnapshot {
  /** Inches on the ground now. */
  depth: number | null;
  /** Inches fallen since July 1, up to this hour. Null if any day is missing:
   *  a total with holes in it would read as a real, smaller number. */
  season: number | null;
  /** 1-12, at the resort. */
  month: number;
}

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function getJson(url: string) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("snow fetch failed");
  return res.json();
}

/** Throws if the current reading can't be had, so the cache keeps its last good
 *  copy. A failed history call only costs the season total. */
export async function fetchSnow(): Promise<SnowSnapshot> {
  // Default units on purpose: depth in metres, snowfall in centimetres.
  const recent = await getJson(
    `https://api.open-meteo.com/v1/forecast?${PLACE}&current=temperature_2m&hourly=snow_depth,snowfall&past_days=${RECENT_DAYS}&forecast_days=1`,
  );
  const now = recent?.current?.time;
  const times = recent?.hourly?.time;
  if (typeof now !== "string" || !Array.isArray(times)) throw new Error("snow response malformed");

  // The history runs a few days behind, so the latest days are added up here.
  // Stopping at this hour keeps snow that's only forecast out of the total.
  let depthM: number | null = null;
  const fell = new Map<string, number>();
  (times as string[]).forEach((t, i) => {
    if (t.slice(0, 13) > now.slice(0, 13)) return;
    depthM = num(recent.hourly.snow_depth?.[i]) ?? depthM;
    const cm = num(recent.hourly.snowfall?.[i]);
    if (cm !== null) fell.set(t.slice(0, 10), (fell.get(t.slice(0, 10)) ?? 0) + cm);
  });

  const today = now.slice(0, 10);
  const month = Number(today.slice(5, 7));
  const start = `${Number(today.slice(0, 4)) - (month < 7 ? 1 : 0)}-07-01`;
  const yesterday = addDays(today, -1);
  if (yesterday >= start) {
    try {
      const past = await getJson(
        `https://archive-api.open-meteo.com/v1/archive?${PLACE}&daily=snowfall_sum&start_date=${start}&end_date=${yesterday}`,
      );
      ((past?.daily?.time ?? []) as string[]).forEach((day, i) => {
        const cm = num(past.daily.snowfall_sum?.[i]);
        if (cm !== null) fell.set(day, cm);
      });
    } catch {
      /* the gap check below drops the total */
    }
  }
  let cm: number | null = 0;
  for (let day = start; day <= today && cm !== null; day = addDays(day, 1)) {
    const f = fell.get(day);
    cm = f === undefined ? null : cm + f;
  }

  return {
    depth: depthM === null ? null : (depthM as number) * 39.3701,
    season: cm === null ? null : cm / 2.54,
    month,
  };
}

const inches = (n: number) => (n < 1 ? "Under 1 in" : `${Math.round(n)} in`);

/** What to say about it, or nothing at all when there's no snow to speak of. */
export function snowFacts({ depth, season, month }: SnowSnapshot): { value: string; label: string }[] {
  const onGround = depth !== null && depth >= 0.25;
  const summer = month >= 6 && month <= 9;
  const fallen = season !== null && season >= 0.25 && !(summer && !onGround);
  const facts: { value: string; label: string }[] = [];
  if (onGround) facts.push({ value: inches(depth), label: "on the ground" });
  else if (fallen && depth !== null) facts.push({ value: "None", label: "on the ground" });
  if (fallen) facts.push({ value: inches(season), label: "this season" });
  return facts;
}
