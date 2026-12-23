import { Noto_Sans_JP, Noto_Serif_JP } from "next/font/google";

// About 70 KB of @font-face rules, so nothing may import this statically: see JapaneseFonts.
const sans = Noto_Sans_JP({ weight: "variable", preload: false, variable: "--font-sans-jp" });
const serif = Noto_Serif_JP({ weight: "variable", preload: false, variable: "--font-serif-jp" });

export const japaneseClasses = [sans.variable, serif.variable];
