import { Be_Vietnam_Pro, JetBrains_Mono, Newsreader } from "next/font/google";

const sans = Be_Vietnam_Pro({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const serif = Newsreader({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-serif" });
const mono = JetBrains_Mono({ subsets: ["latin", "vietnamese"], variable: "--font-mono" });

export const fontVariables = `${sans.variable} ${serif.variable} ${mono.variable}`;
