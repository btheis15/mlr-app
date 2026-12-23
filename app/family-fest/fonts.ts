import { Cinzel, Playfair_Display } from "next/font/google";
import localFont from "next/font/local";

// The heading fonts a fest year can pick (keys in FEST_FONTS, lib/festTheme.ts).
// Cinzel + Playfair were here first. The rest are files in ./fonts (all SIL Open
// Font License, licences alongside), so they can't fail a deploy by failing to
// download. `preload: false` = a phone only fetches the one this year uses.
const cinzel = Cinzel({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-cinzel", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-playfair", display: "swap" });
const righteous = localFont({ src: "./fonts/righteous.woff2", variable: "--font-righteous", display: "swap", preload: false });
const shrikhand = localFont({ src: "./fonts/shrikhand.woff2", variable: "--font-shrikhand", display: "swap", preload: false });
const rye = localFont({ src: "./fonts/rye.woff2", variable: "--font-rye", display: "swap", preload: false });
const limelight = localFont({ src: "./fonts/limelight.woff2", variable: "--font-limelight", display: "swap", preload: false });
const fredoka = localFont({ src: "./fonts/fredoka.woff2", variable: "--font-fredoka", display: "swap", preload: false });

/** Class list that makes every heading font available to whatever it wraps. */
export const FEST_FONT_CLASS = [cinzel, playfair, righteous, shrikhand, rye, limelight, fredoka]
  .map((f) => f.variable)
  .join(" ");
