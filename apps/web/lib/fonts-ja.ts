import { Noto_Serif_JP } from "next/font/google";

// Many KB of @font-face rules, so nothing may import this statically: see JapaneseFont.
// Japanese is always set in serif (Mincho), also inside sans-serif text: see tokens.css.
const serif = Noto_Serif_JP({ weight: "variable", preload: false, variable: "--font-serif-jp" });

export const japaneseClass = serif.variable;
export const japaneseFamily = serif.style.fontFamily;
