"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { describeWeather, WeatherGlyph, type Sky } from "@/components/WeatherGlyph";
import { formatHour } from "@/lib/format";
import { fetchSnow, snowFacts, type SnowSnapshot } from "@/lib/snow";
import { useCachedResource } from "@/lib/swrCache";

// Open-Meteo, no API key needed. Lat/long is Tomahawk, WI (the resort). Every
// time it returns is Central wall-clock ("2026-01-05T16:00"), so hours are read
// straight off the string and never go through the viewer's own timezone.
const FORECAST_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=45.53492&longitude=-89.69830" +
  "&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m" +
  "&hourly=temperature_2m,weather_code,is_day,precipitation_probability" +
  "&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset" +
  "&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FChicago&forecast_days=6";

const CACHE_MS = 30 * 60 * 1000; // 30 minutes
const SNOW_CACHE_MS = 12 * 60 * 60 * 1000; // 12 hours: it moves slowly
const HOURS_SHOWN = 12;

interface HourForecast {
  label: string;
  temp: number;
  code: number;
  night: boolean;
  precipProb: number | null;
}

interface DayForecast {
  /** "Today", "Mon", "Tue", … */
  day: string;
  hi: number;
  lo: number;
  code: number;
  /** Chance of precipitation, 0-100, that day's max. */
  precipProb: number | null;
}

interface WeatherSnapshot {
  temp: number;
  feels: number | null;
  wind: number | null;
  code: number;
  night: boolean;
  /** "4:18 PM", with which one it is: whichever comes next. */
  sun: { label: "Sunrise" | "Sunset"; time: string } | null;
  hours: HourForecast[];
  /** Today first. Never empty. */
  days: DayForecast[];
}

const num = (v: unknown): number | null => (typeof v === "number" ? v : null);

/** "2026-01-05T16:18" → "4:18 PM". */
function clock(iso: string): string {
  const h = Number(iso.slice(11, 13));
  return formatHour(h).replace(" ", `:${iso.slice(14, 16)} `);
}

/** Fetch + validate the Open-Meteo forecast. THROWS on any failure (bad
 *  network, blocked fetch, malformed response) so the SWR cache keeps the last
 *  good snapshot instead of overwriting it with nothing. */
async function fetchWeather(): Promise<WeatherSnapshot> {
  const res = await fetch(FORECAST_URL, { cache: "no-store" });
  if (!res.ok) throw new Error("weather fetch failed");
  const data = await res.json();
  const cur = data?.current ?? {};
  const temp = num(cur.temperature_2m);
  const code = num(cur.weather_code);

  const d = data?.daily ?? {};
  const days: DayForecast[] = [];
  ((d.time ?? []) as string[]).forEach((date, i) => {
    const hi = num(d.temperature_2m_max?.[i]);
    const lo = num(d.temperature_2m_min?.[i]);
    const dayCode = num(d.weather_code?.[i]);
    if (hi === null || lo === null || dayCode === null) return;
    days.push({
      day: i === 0 ? "Today" : new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" }),
      hi,
      lo,
      code: dayCode,
      precipProb: num(d.precipitation_probability_max?.[i]),
    });
  });
  if (temp === null || code === null || days[0]?.day !== "Today") throw new Error("weather response malformed");

  const now: string = typeof cur.time === "string" ? cur.time : "";
  const h = data?.hourly ?? {};
  const times: string[] = h.time ?? [];
  const start = now ? times.findIndex((t) => t.slice(0, 13) === now.slice(0, 13)) : -1;
  const hours: HourForecast[] = [];
  for (let i = start; start >= 0 && i < times.length && hours.length < HOURS_SHOWN; i++) {
    const t = num(h.temperature_2m?.[i]);
    const c = num(h.weather_code?.[i]);
    if (t === null || c === null) continue;
    const first = i === start;
    hours.push({
      label: first ? "Now" : formatHour(Number(times[i].slice(11, 13))),
      // The first one is right now, so it has to agree with the big number.
      temp: first ? temp : t,
      code: first ? code : c,
      night: (first ? cur.is_day : h.is_day?.[i]) === 0,
      precipProb: num(h.precipitation_probability?.[i]),
    });
  }

  const nextSun = (
    [
      ["Sunrise", d.sunrise?.[0]],
      ["Sunset", d.sunset?.[0]],
      ["Sunrise", d.sunrise?.[1]],
    ] as ["Sunrise" | "Sunset", unknown][]
  ).find(([, t]) => now && typeof t === "string" && t > now);

  return {
    temp,
    feels: num(cur.apparent_temperature),
    wind: num(cur.wind_speed_10m),
    code,
    night: cur.is_day === 0,
    sun: nextSun ? { label: nextSun[0], time: clock(nextSun[1] as string) } : null,
    hours,
    days,
  };
}

// Whole literals, so Tailwind can see them.
const SKY_BG = {
  clear: "from-sky-clear-top to-sky-clear-low",
  cloud: "from-sky-cloud-top to-sky-cloud-low",
  wet: "from-sky-wet-top to-sky-wet-low",
  night: "from-sky-night-top to-sky-night-low",
};
function skyBg(sky: Sky, night: boolean): string {
  if (night) return SKY_BG.night;
  if (sky === "clear" || sky === "partly") return SKY_BG.clear;
  return sky === "rain" || sky === "storm" || sky === "ice" ? SKY_BG.wet : SKY_BG.cloud;
}

/** A row of pines, drawn once: [center x, half width, height]. */
const PINES = [
  [6, 11, 25], [22, 9, 17], [38, 12, 29], [56, 9, 19], [71, 10, 23], [88, 8, 14], [103, 9, 18], [120, 8, 13],
  [137, 9, 16], [154, 8, 12], [171, 9, 15], [189, 8, 12], [206, 9, 17], [224, 8, 13], [241, 9, 16], [259, 8, 14],
  [275, 9, 19], [292, 10, 23], [309, 9, 17], [326, 12, 28], [344, 10, 21], [361, 13, 32], [380, 10, 22], [396, 11, 27],
]
  .map(([x, w, h]) => {
    const y = (f: number) => (36 - h * f).toFixed(1);
    return `M${x} ${y(1)}L${x + w * 0.5} ${y(0.62)}H${x + w * 0.28}L${x + w * 0.78} ${y(0.3)}H${x + w * 0.45}L${x + w} 36H${x - w}L${x - w * 0.45} ${y(0.3)}H${x - w * 0.78}L${x - w * 0.28} ${y(0.62)}H${x - w * 0.5}Z`;
  })
  .join("");

const STARS = [[118, 6], [176, 8], [221, 5], [268, 9], [286, 27], [306, 14], [276, 46], [298, 62], [330, 6], [385, 13], [16, 9], [64, 6]];

const deg = (n: number) => `${Math.round(n) || 0}°`;

/**
 * "What's it like Up North": a sky that matches the weather and time of day over
 * a pine treeline, with the current temperature for Tomahawk, WI (Open-Meteo, no
 * key, no backend). Tapping it opens the next 12 hours and six days underneath.
 *
 * Public, no sign-in gate. Cached through the shared SWR cache (localStorage,
 * 30-minute TTL) so it paints instantly on a cold open. Renders nothing before
 * the first successful fetch: this is a nice-to-have, never worth an error state.
 */
export function WeatherCard() {
  const { data: snap } = useCachedResource<WeatherSnapshot | null>(
    "weather.v2", // bump when WeatherSnapshot changes shape
    null,
    fetchWeather,
    { persist: "local", ttlMs: CACHE_MS },
  );
  // Its own fetch, so a problem with the snow numbers never costs the forecast.
  const { data: snow } = useCachedResource<SnowSnapshot | null>("snow.v1", null, fetchSnow, { persist: "local", ttlMs: SNOW_CACHE_MS });
  const [open, setOpen] = useState(false);

  if (!snap) return null;

  const { sky, label } = describeWeather(snap.code);
  const today = snap.days[0];
  const snowNow = snow ? snowFacts(snow) : [];
  const weekLo = Math.min(snap.temp, ...snap.days.map((d) => d.lo));
  const weekHi = Math.max(snap.temp, ...snap.days.map((d) => d.hi));
  const at = (t: number) => ((t - weekLo) / Math.max(1, weekHi - weekLo)) * 100;
  const facts = [
    snap.feels !== null && { label: "Feels like", value: deg(snap.feels) },
    snap.wind !== null && { label: "Wind", value: `${Math.round(snap.wind)} mph` },
    snap.sun && { label: snap.sun.label, value: snap.sun.time },
  ].filter((f) => !!f);

  return (
    <section aria-label="Weather in Tomahawk" className="overflow-hidden rounded-2xl bg-sky-ground text-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="relative block w-full text-left"
      >
        <span className={`relative block bg-gradient-to-b ${skyBg(sky, snap.night)}`}>
        {snap.night && (sky === "clear" || sky === "partly") && (
          <svg aria-hidden className="absolute inset-0 h-full w-full fill-white/70" viewBox="0 0 400 110" preserveAspectRatio="xMidYMin slice">
            {STARS.map(([x, y], i) => (
              <circle key={x} cx={x} cy={y} r={i % 3 ? 0.9 : 1.4} />
            ))}
          </svg>
        )}
        <svg aria-hidden className="absolute inset-x-0 bottom-4 h-9 w-full fill-sky-ground" viewBox="0 0 400 36" preserveAspectRatio="xMidYMax slice">
          <path d={PINES} />
          <path d="M0 32h400v4H0z" />
        </svg>

        <span aria-hidden className="absolute inset-x-0 -bottom-px h-4.5 bg-sky-ground" />

        <span className="relative flex items-center gap-3 px-4 pb-11 pt-3.5">
          <span className="text-5xl font-light leading-none max-[359px]:text-4xl tracking-tighter tabular-nums">{deg(snap.temp)}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-tight">{label}</span>
            <span className="mt-0.5 block truncate text-sm leading-tight">Tomahawk</span>
            <span className="mt-0.5 block text-sm leading-tight tabular-nums">
              <span className="whitespace-nowrap">H {deg(today.hi)}</span>{" "}
              <span className="whitespace-nowrap">L {deg(today.lo)}</span>
            </span>
          </span>
          <WeatherGlyph sky={sky} night={snap.night} size={48} />
        </span>
        </span>
        {snowNow.length > 0 && (
          <span className="relative -mt-2.5 flex flex-wrap items-center justify-center gap-x-4 px-4 pb-5 text-sm">
            {snowNow.map((f) => (
              <span key={f.label} className="flex items-center gap-1.5 whitespace-nowrap">
                {f.label === "on the ground" && <SnowGlyph />}
                <span>
                  {f.label === "on the ground" && <span className="sr-only">Snow: </span>}
                  <span className="font-semibold tabular-nums">{f.value}</span> {f.label}
                </span>
              </span>
            ))}
          </span>
        )}
        <span aria-hidden className={`absolute bottom-0 left-1/2 -ml-2.5 transition-transform ${open ? "-rotate-90" : "rotate-90"}`}>
          <Icon name="chevron" size={20} strokeWidth={2.4} />
        </span>
      </button>

      {open && (
        <div className="space-y-3 px-4 pb-4 pt-2">
          {facts.length > 0 && (
            <dl className="flex justify-between gap-2">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-white/75">{f.label}</dt>
                  <dd className="text-base font-semibold tabular-nums">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {snap.hours.length > 0 && (
            <ul aria-label="Next 12 hours" className="-mx-4 flex gap-1 overflow-x-auto border-y border-white/15 px-3 py-3 [scrollbar-width:none]">
              {snap.hours.map((h) => (
                <li key={h.label} className="flex w-13 shrink-0 flex-col items-center gap-1">
                  <span className="whitespace-nowrap text-xs font-medium text-white/85">{h.label}</span>
                  <WeatherGlyph sky={describeWeather(h.code).sky} night={h.night} size={28} />
                  <span className="sr-only">{describeWeather(h.code).label}</span>
                  <span className="text-base font-semibold tabular-nums">{deg(h.temp)}</span>
                  <Chance pct={h.precipProb} />
                </li>
              ))}
            </ul>
          )}

          <ul aria-label="Next six days" className="@container space-y-1.5">
            {snap.days.map((d, i) => (
              <li key={d.day} className="flex items-center gap-2 text-base tabular-nums @max-[16rem]:gap-1">
                <span className="w-13 shrink-0 font-medium @max-[16rem]:w-11">{d.day}</span>
                <WeatherGlyph sky={describeWeather(d.code).sky} size={28} />
                <span className="sr-only">{describeWeather(d.code).label}</span>
                <span className="w-9 shrink-0">
                  <Chance pct={d.precipProb} />
                </span>
                <span className="w-9 shrink-0 text-right text-white/75 @max-[16rem]:ml-auto @max-[16rem]:w-auto">
                  <span className="sr-only">Low </span>
                  {deg(d.lo)}
                </span>
                {/* Where this day sits in the week's range; the dot is right now. Hidden
                    when a small phone or large text leaves no room to read it. */}
                <span aria-hidden className="relative h-1.5 min-w-0 flex-1 rounded-full bg-white/15 @max-[16rem]:hidden">
                  <span
                    className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-drop to-sky-sun"
                    style={{ left: `${at(d.lo)}%`, right: `${100 - at(d.hi)}%` }}
                  />
                  {i === 0 && (
                    <span
                      className="absolute -top-0.5 -ml-1.25 h-2.5 w-2.5 rounded-full bg-white ring-2 ring-sky-ground"
                      style={{ left: `${at(snap.temp)}%` }}
                    />
                  )}
                </span>
                <span className="w-9 shrink-0 text-right font-semibold @max-[16rem]:w-auto @max-[16rem]:min-w-8">
                  <span className="sr-only">High </span>
                  {deg(d.hi)}
                </span>
              </li>
            ))}
          </ul>

          <Sources snow={snowNow.map((f) => f.label)} />
        </div>
      )}
    </section>
  );
}

/** Where the numbers come from, tucked behind a small link. It only explains
 *  the snow figures that are on the card right now. */
function Sources({ snow }: { snow: string[] }) {
  const [show, setShow] = useState(false);
  const link = "font-semibold text-white underline underline-offset-2";
  return (
    <div className="-mb-3 text-center text-xs text-white/75">
      <button type="button" onClick={() => setShow((s) => !s)} aria-expanded={show} className="min-h-11 px-4 underline underline-offset-2">
        {show ? "Hide sources" : "Where does this come from?"}
      </button>
      {show && (
        <dl className="space-y-2.5 pb-3 text-left text-sm leading-snug text-white/85">
          <div>
            <dt className="font-semibold text-white">Temperature and forecast</dt>
            <dd>
              {"From "}
              <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className={link}>
                Open-Meteo
              </a>
              {", a free service that combines forecasts from national weather agencies, including NOAA in the U.S. It’s for Tomahawk, not a thermometer at the resort."}
            </dd>
          </div>
          {snow.includes("on the ground") && (
            <div>
              <dt className="font-semibold text-white">Snow on the ground</dt>
              <dd>Also from Open-Meteo. It&rsquo;s a computer estimate for the area, so the yard may be different.</dd>
            </div>
          )}
          {snow.includes("this season") && (
            <div>
              <dt className="font-semibold text-white">Snow this season</dt>
              <dd>
                {"Estimated snowfall added up since July 1, from Open-Meteo’s "}
                <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank" rel="noopener noreferrer" className={link}>
                  weather history
                </a>
                {" plus its latest numbers for the last few days."}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

function SnowGlyph() {
  return (
    <svg aria-hidden width={16} height={16} viewBox="0 0 24 24" fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 stroke-sky-drop">
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path key={a} d="M12 12V2.500M9.500 4.500 12 7l2.500-2.500" transform={`rotate(${a} 12 12)`} />
      ))}
    </svg>
  );
}

/** Chance of rain or snow. Keeps its line when there's nothing worth saying, so
 *  the rows and columns stay lined up. */
function Chance({ pct }: { pct: number | null }) {
  return (
    <span className="block h-4 text-xs font-semibold leading-4 text-sky-drop">
      {pct !== null && pct >= 10 && (
        <>
          {pct}%<span className="sr-only"> chance of rain or snow</span>
        </>
      )}
    </span>
  );
}
