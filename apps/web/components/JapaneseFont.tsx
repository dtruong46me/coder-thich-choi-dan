"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Kanji fill their whole box, so next to Latin letters of the same size they look bigger. */
const SCALE = "92%";

/** Copies the font under a second name with smaller letters, for serif text (--serif in tokens.css). */
function addScaledFont(family: string) {
  const root = document.documentElement;
  if (root.style.getPropertyValue("--font-serif-jp-text")) return;
  const name = family.split(",")[0].replace(/["']/g, "").trim();
  for (const sheet of document.styleSheets) {
    let faces: CSSFontFaceRule[];
    try {
      faces = [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule && rule.style.getPropertyValue("font-family").replace(/["']/g, "") === name);
    } catch {
      continue; // another site's stylesheet, such as a browser extension's
    }
    if (!faces.length) continue;
    // In the same sheet, so the font files' relative addresses stay right.
    for (const face of faces)
      sheet.insertRule(face.cssText.replace(/font-family:[^;]+;/, `font-family: "Japanese Text"; size-adjust: ${SCALE};`), sheet.cssRules.length);
    root.style.setProperty("--font-serif-jp-text", `"Japanese Text", ${family}`);
    return;
  }
}

/** Loads the Japanese serif font once a page shows Japanese text, or right away with `always`. */
export function JapaneseFont({ always = false }: { always?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!always && !JAPANESE.test(document.body.textContent ?? "")) return;
    import("@/lib/fonts-ja").then(({ japaneseClass, japaneseFamily }) => {
      document.documentElement.classList.add(japaneseClass);
      addScaledFont(japaneseFamily);
    }).catch(() => {});
  }, [always, pathname]);
  return null;
}
