"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";
import { useSeason, type Season } from "@/lib/season";

// Seasonal dressing for the MLR logo, drawn as an SVG overlay that sits exactly
// on top of the logo image (viewBox = the logo's 1340×896 pixels, so every
// coordinate below is a spot on the artwork).
//
// Two modes share one drawing:
//   • animate — the splash: a short (~2.4s) intro that ends in the final state
//     (leaves fall and land, snow falls and settles, flowers grow, the sun rises).
//   • still   — the header: that final state as a snapshot, no motion.
// The base styles ARE the final state; animations only live under `.fx-anim`
// (app/globals.css), so reduce-motion (which kills animations) and the still
// header both naturally show the snapshot.

// Nothing here may look mirrored or marched in step, so every piece gets its own
// size, drift, speed and start time, reshuffled on each app open. One seed per open,
// shared by the splash and the header, so the header shows the scene the splash made.
// (Safe from hydration mismatches: nothing draws until the season is known on the client.)
const SEED = Math.floor(Math.random() * 2 ** 32);
type Rand = (min: number, max: number) => number;
function randomizer(salt: number): Rand {
  let a = (SEED + salt * 0x9e3779b9) >>> 0;
  return (min, max) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return min + (((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (max - min);
  };
}
/** CSS custom properties for one falling piece (see mlr-fx-leaf / mlr-fx-flake). */
const vars = (v: Record<string, string>) => v as CSSProperties;
const secs = (n: number) => `${n.toFixed(2)}s`;
const px = (n: number) => `${n.toFixed(0)}px`;

type Leaf = { x: number; y: number; r: number; c: string; s?: number };
const LEAVES: Leaf[] = [
  { x: 430, y: 478, r: -60, c: "#d9531e" },
  { x: 520, y: 500, r: -30, c: "#e8a317", s: 1.15 },
  { x: 660, y: 522, r: 10, c: "#b5341c" },
  { x: 760, y: 506, r: 20, c: "#c9771a", s: 1.1 },
  { x: 900, y: 476, r: 50, c: "#e8a317" },
  { x: 1010, y: 568, r: 75, c: "#d9531e", s: 1.15 },
  { x: 300, y: 590, r: -20, c: "#b5341c" },
  { x: 850, y: 622, r: 35, c: "#d9531e" },
  { x: 570, y: 410, r: 25, c: "#e8a317", s: 0.9 },
  { x: 1090, y: 330, r: -40, c: "#c9771a", s: 0.9 },
  { x: 250, y: 330, r: 55, c: "#d9531e", s: 0.9 },
];

/** Where a flake may hang: open sky, clear of the trees, the cabin and the lettering. */
const inSky = (x: number, y: number) =>
  !(y > 175 && x > 405 && x < 935) && !(y > 440 && x > 270 && x < 1070);

/** Flakes still in the air at the end. Mostly small with a few big ones, and free to
 *  bunch up or leave gaps; even spacing is what made the old set look like a pattern. */
function flakes(rand: Rand) {
  const out: { x: number; y: number; r: number }[] = [];
  const want = Math.round(rand(15, 20));
  for (let tries = 0; out.length < want && tries < 400; tries++) {
    const x = rand(70, 1270);
    const y = rand(20, 540);
    const r = 6 + 10 * rand(0, 1) ** 2.2;
    if (inSky(x, y) && out.every((f) => Math.hypot(f.x - x, f.y - y) > f.r + r + 14)) out.push({ x, y, r });
  }
  return out;
}

// Snow, measured off the artwork so each piece follows an edge that's really there.
// (If the logo art ever changes, these have to be re-measured with it.)

/** Snow on a treetop: [tip x, tip y, how far down it comes]. Every pine in the logo
 *  has the same rounded tip and slope, so the sides land on the tree's own edges. */
const TREETOPS: [number, number, number][] = [
  [463, 400, 17], [499, 340, 27], [547, 262, 36], [611, 224, 38], [804, 244, 42], [863, 324, 27],
];
function treetop([x, y, d]: [number, number, number], rand: Rand): string {
  // Each side reaches down its own amount, so no cap is a mirror image of itself.
  const side = () => {
    const depth = d * rand(0.55, 1.12);
    return { depth, w: 10 + 0.385 * (depth - 8) };
  };
  const l = side();
  const r = side();
  const sag = () => d * rand(0.12, 0.42);
  const mid = rand(-0.3, 0.3) * Math.min(l.w, r.w);
  const midY = y + (l.depth + r.depth) / 2 - 2;
  return (
    `M${x - l.w},${y + l.depth} L${x - 9},${y + 7} Q${x - 6},${y - 4} ${x},${y - 4} Q${x + 6},${y - 4} ${x + 9},${y + 7} L${x + r.w},${y + r.depth}` +
    ` Q${x + r.w * 0.7},${y + r.depth + sag()} ${x + mid},${midY}` +
    ` Q${x - l.w * 0.6},${y + l.depth + sag()} ${x - l.w},${y + l.depth}Z`
  );
}

/** Snow resting on a branch end: [upper x, y, lower x, y] along the tree's outline. */
const BRANCHES: [number, number, number, number][] = [
  [525, 304, 515, 331], [568, 304, 578, 331], [587, 281, 579, 303], [635, 281, 642, 303],
  [779, 296, 770, 320], [829, 296, 838, 320], [484, 369, 476, 391], [879, 361, 888, 383],
  [454, 417, 447, 436], [889, 410, 898, 436], [447, 452, 440, 473], [898, 462, 909, 491], [440, 484, 433, 506],
];
function branch([x1, y1, tipX, tipY]: [number, number, number, number], rand: Rand): string {
  // Stop anywhere along the edge: some branches hold a full load, some a dusting.
  const t = rand(0.5, 1);
  const x2 = x1 + (tipX - x1) * t;
  const y2 = y1 + (tipY - y1) * t;
  const inward = x2 < x1 ? 1 : -1;
  return `M${x1},${y1} L${x2 - inward * 2},${y2 - 4} Q${x2 - inward},${y2 + 4} ${x2 + inward * 8},${y2 + 1} Q${x2 + inward * 15},${y2 - 4} ${x1 + inward * 3},${(y1 + y2) / 2} Q${x1 + inward * 5},${y1 + 5} ${x1},${y1}Z`;
}

/** The cabin and the hill, top to bottom. */
const LEDGES = [
  // chimney
  "M683,326 Q683,313 699,313 Q715,313 715,326 Q711,334 705,328 Q699,336 692,328 Q686,334 683,326Z",
  // both slopes of the front gable
  "M536,417 L603,336 Q609,328 615,336 L687,419 Q690,427 682,427 L609,343 L543,421 Q535,425 536,417Z",
  // the long roof's eave
  "M684,421 L796,430 Q793,441 783,435 Q773,446 761,434 Q750,441 740,432 Q727,443 716,430 Q705,437 698,428 Q690,433 684,421Z",
  // the ground: one blanket over the whole hill, drifted against the trees and cabin.
  // Its lower edge leaves the hill's green line showing and dips around the "k" and "l".
  "M364,569 Q396,532 434,508 Q466,491 503,495 Q533,480 565,484 Q600,473 637,479 Q676,470 716,478 Q754,473 790,484 Q828,481 858,494 Q888,493 908,508 Q944,528 977,569 Q930,535 880,518 Q800,500 735,495 L674,493 Q656,486 638,492 Q560,498 492,516 L485,509 Q471,504 456,511 L450,525 Q405,543 364,569Z",
];

/** Every treetop, the cabin and the ground, but only some branches: wind strips a few bare. */
const settledSnow = (rand: Rand) => [
  ...TREETOPS.map((t) => treetop(t, rand)),
  ...BRANCHES.filter(() => rand(0, 1) < 0.62).map((b) => branch(b, rand)),
  ...LEDGES,
];

type Flower = { x: number; h: number; c: string };
const FLOWERS: Flower[] = [
  { x: 90, h: 120, c: "#ec6fa0" },
  { x: 190, h: 90, c: "#f6c445" },
  { x: 290, h: 60, c: "#a97bd8" },
  { x: 560, h: 34, c: "#ffffff" },
  { x: 790, h: 40, c: "#f6c445" },
  { x: 1050, h: 62, c: "#ec6fa0" },
  { x: 1150, h: 100, c: "#a97bd8" },
  { x: 1250, h: 140, c: "#f6c445" },
];

function Fall() {
  const leaves = useMemo(() => {
    const rand = randomizer(1);
    return LEAVES.map((l) => ({
      ...l,
      x: l.x + rand(-26, 26),
      y: l.y + rand(-10, 10),
      r: rand(-180, 180),
      s: (l.s ?? 1) * rand(0.8, 1.25),
      style: vars({
        "--dx": px(rand(-190, 190)),
        "--sway": px(rand(-110, 110)),
        "--spin": `${rand(-420, 420).toFixed(0)}deg`,
        "--d": secs(rand(0, 0.8)),
        "--t": secs(rand(1.4, 2.3)),
      }),
    }));
  }, []);
  return (
    <>
      {leaves.map((l, i) => (
        <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.r}) scale(${l.s * 1.35})`}>
          <g className="fx-leaf" style={l.style}>
            <path d="M0,-34 C24,-24 28,10 0,34 C-28,10 -24,-24 0,-34Z" fill={l.c} />
            <path d="M0,-30 L0,40" stroke="#00000033" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      ))}
    </>
  );
}

function Winter({ animate }: { animate: boolean }) {
  const stroke = "#a9c4da";
  const scene = useMemo(() => {
    const rand = randomizer(2);
    const wind = rand(-70, 70); // one breeze leans the whole snowfall a little
    return {
      snow: settledSnow(rand).map((d) => ({ d, style: vars({ "--d": secs(rand(0.7, 1.7)) }) })),
      flakes: flakes(rand).map((f) => ({
        ...f,
        style: vars({
          "--dx": px(-wind + rand(-90, 90)),
          "--sway": px(rand(-55, 55)),
          "--fall": px(-rand(300, 620)),
          "--d": secs(rand(0, 0.9)),
          "--t": secs(rand(1.3, 2.7)),
        }),
      })),
      // Splash only: flakes that blow on through instead of stopping.
      passing: Array.from({ length: 26 }, () => {
        const size = rand(0, 1) ** 1.8;
        return {
          x: rand(-120, 1460),
          r: 4 + 8 * size,
          style: vars({
            "--dx": px(wind * 2 + rand(-80, 80)),
            "--sway": px(rand(-60, 60)),
            "--d": secs(rand(-1.2, 1.4)),
            "--t": secs(4.2 - 1.6 * size + rand(-0.5, 0.5)), // the big, near ones fall faster
          }),
        };
      }),
    };
  }, []);
  return (
    <>
      {scene.snow.map((s, i) => (
        <path
          key={i}
          className="fx-settle"
          d={s.d}
          fill="#fff"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
          style={s.style}
        />
      ))}
      {scene.flakes.map((f, i) => (
        <g key={i} transform={`translate(${f.x} ${f.y})`}>
          <circle className="fx-flake" r={f.r} fill="#fff" stroke={stroke} strokeWidth="3" style={f.style} />
        </g>
      ))}
      {animate &&
        scene.passing.map((f, i) => (
          <g key={i} transform={`translate(${f.x} 0)`}>
            <circle className="fx-passing" r={f.r} fill="#fff" stroke={stroke} strokeWidth="2.5" style={f.style} />
          </g>
        ))}
    </>
  );
}

function Spring() {
  const flowers = useMemo(() => {
    const rand = randomizer(3);
    return FLOWERS.map((f) => ({
      c: f.c,
      x: f.x + rand(-28, 28),
      h: f.h * rand(0.75, 1.2),
      bend: rand(-16, 16),
      leaf: rand(0, 1) < 0.5 ? -1 : 1,
      leafAt: rand(0.3, 0.6),
      turn: rand(0, 72),
      size: rand(0.85, 1.15),
      d: secs(rand(0, 1.1)),
    }));
  }, []);
  return (
    <>
      {flowers.map((f, i) => (
        <g key={i} transform={`translate(${f.x} 884)`} style={vars({ "--d": f.d })}>
          <path
            className="fx-stem"
            d={`M0,0 C${f.bend},${-f.h * 0.4} ${-f.bend * 0.7},${-f.h * 0.75} 0,${-f.h}`}
            fill="none"
            stroke="#3f8f4a"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <ellipse
            className="fx-sprout"
            cx={f.leaf * 16}
            cy={-f.h * f.leafAt}
            rx="16"
            ry="7"
            fill="#56a85f"
            transform={`rotate(${f.leaf * -30} ${f.leaf * 16} ${-f.h * f.leafAt})`}
          />
          <g transform={`translate(0 ${-f.h}) rotate(${f.turn}) scale(${f.size})`}>
            <g className="fx-bloom">
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx="0" cy="-17" rx="10" ry="16" fill={f.c} stroke="#00000022" strokeWidth="1.5" transform={`rotate(${a})`} />
              ))}
              <circle r="8" fill={f.c === "#f6c445" ? "#d9822b" : "#f6c445"} />
            </g>
          </g>
        </g>
      ))}
    </>
  );
}

function Summer() {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <g transform="translate(1180 150)">
      <g className="fx-sun">
        <circle className="fx-glow" r="92" fill="#ffd34d" opacity="0.28" />
        {rays.map((a) => (
          <line key={a} x1="0" y1="-76" x2="0" y2="-98" stroke="#f6a81a" strokeWidth="9" strokeLinecap="round" transform={`rotate(${a})`} />
        ))}
        <circle r="58" fill="#ffc933" stroke="#f6a81a" strokeWidth="5" />
      </g>
    </g>
  );
}

const ART: Record<Season, (p: { animate: boolean }) => ReactNode> = {
  fall: Fall,
  winter: Winter,
  spring: Spring,
  summer: Summer,
};

/**
 * Absolutely fills its (relative) parent, which must be exactly the logo's box.
 * Renders nothing until the season is known (client-side, after mount).
 */
export function SeasonalLogoFX({ animate }: { animate: boolean }) {
  const season = useSeason();
  if (!season) return null;
  const Art = ART[season];
  return (
    <svg
      aria-hidden
      viewBox="0 0 1340 896"
      className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${animate ? "fx-anim" : ""}`}
      data-season={season}
    >
      <Art animate={animate} />
    </svg>
  );
}
