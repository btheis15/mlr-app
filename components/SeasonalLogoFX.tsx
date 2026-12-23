"use client";

import type { ReactNode } from "react";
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

const FLAKES: [number, number, number][] = [
  [300, 200, 11], [430, 120, 9], [560, 80, 12], [765, 212, 7], [830, 90, 11],
  [960, 180, 7], [1090, 250, 9], [220, 380, 7], [1160, 430, 8], [330, 270, 6],
  [1075, 360, 6], [140, 520, 8], [1250, 560, 7], [660, 60, 6],
];

// Snow, measured off the artwork so each piece follows an edge that's really there.
// (If the logo art ever changes, these have to be re-measured with it.)

/** Snow on a treetop: [tip x, tip y, how far down it comes]. Every pine in the logo
 *  has the same rounded tip and slope, so the sides land on the tree's own edges. */
const TREETOPS: [number, number, number][] = [
  [463, 400, 17], [499, 340, 27], [547, 262, 36], [611, 224, 38], [804, 244, 42], [863, 324, 27],
];
function treetop([x, y, d]: [number, number, number]): string {
  const w = 10 + 0.385 * (d - 8);
  const drip = d * 0.3;
  return (
    `M${x - w},${y + d} L${x - 9},${y + 7} Q${x - 6},${y - 4} ${x},${y - 4} Q${x + 6},${y - 4} ${x + 9},${y + 7} L${x + w},${y + d}` +
    ` Q${x + w * 0.72},${y + d + drip} ${x + w * 0.36},${y + d - 2} Q${x},${y + d + drip * 1.5} ${x - w * 0.36},${y + d - 2}` +
    ` Q${x - w * 0.72},${y + d + drip} ${x - w},${y + d}Z`
  );
}

/** Snow resting on a branch end: [upper x, y, lower x, y] along the tree's outline. */
const BRANCHES: [number, number, number, number][] = [
  [525, 304, 515, 331], [568, 304, 578, 331], [587, 281, 579, 303], [635, 281, 642, 303],
  [779, 296, 770, 320], [829, 296, 838, 320], [484, 369, 476, 391], [879, 361, 888, 383],
  [454, 417, 447, 436], [889, 410, 898, 436], [447, 452, 440, 473], [898, 462, 909, 491], [440, 484, 433, 506],
];
function branch([x1, y1, x2, y2]: [number, number, number, number]): string {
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

const SNOW = [...TREETOPS.map(treetop), ...BRANCHES.map(branch), ...LEDGES];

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
  return (
    <>
      {LEAVES.map((l, i) => (
        <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.r}) scale(${(l.s ?? 1) * 1.35})`}>
          <g
            className="fx-leaf"
            style={{ ["--dx" as string]: `${(i % 2 ? 1 : -1) * (60 + (i % 4) * 25)}px`, ["--d" as string]: `${(i * 0.06).toFixed(2)}s` }}
          >
            <path d="M0,-34 C24,-24 28,10 0,34 C-28,10 -24,-24 0,-34Z" fill={l.c} />
            <path d="M0,-30 L0,40" stroke="#00000033" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>
      ))}
    </>
  );
}

function Winter() {
  const stroke = "#a9c4da";
  return (
    <>
      {SNOW.map((d, i) => (
        <path
          key={i}
          className="fx-settle"
          d={d}
          fill="#fff"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
          style={{ ["--d" as string]: `${(1 + (i % 6) * 0.09).toFixed(2)}s` }}
        />
      ))}
      {FLAKES.map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle
            className="fx-flake"
            r={r * 1.3}
            fill="#fff"
            stroke={stroke}
            strokeWidth="3"
            style={{ ["--d" as string]: `${(i * 0.07).toFixed(2)}s`, ["--dx" as string]: `${(i % 2 ? 1 : -1) * 40}px` }}
          />
        </g>
      ))}
    </>
  );
}

function Spring() {
  return (
    <>
      {FLOWERS.map((f, i) => {
        const base = 884;
        const d = `${(i * 0.14).toFixed(2)}s`;
        return (
          <g key={i} transform={`translate(${f.x} ${base})`} style={{ ["--d" as string]: d }}>
            <path
              className="fx-stem"
              d={`M0,0 C${i % 2 ? 14 : -14},${-f.h * 0.4} ${i % 2 ? -10 : 10},${-f.h * 0.75} 0,${-f.h}`}
              fill="none"
              stroke="#3f8f4a"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <ellipse
              className="fx-sprout"
              cx={i % 2 ? 16 : -16}
              cy={-f.h * 0.45}
              rx="16"
              ry="7"
              fill="#56a85f"
              transform={`rotate(${i % 2 ? -30 : 30} ${i % 2 ? 16 : -16} ${-f.h * 0.45})`}
            />
            <g transform={`translate(0 ${-f.h})`}>
              <g className="fx-bloom">
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse key={a} cx="0" cy="-17" rx="10" ry="16" fill={f.c} stroke="#00000022" strokeWidth="1.5" transform={`rotate(${a})`} />
                ))}
                <circle r="8" fill={f.c === "#f6c445" ? "#d9822b" : "#f6c445"} />
              </g>
            </g>
          </g>
        );
      })}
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

const ART: Record<Season, () => ReactNode> = {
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
      <Art />
    </svg>
  );
}
