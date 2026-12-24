import type { CSSProperties } from "react";
import type { SiteSettings } from "@ctcd/core/types";

const LINE = { compact: "1.5", normal: "1.62", relaxed: "1.75" };
const PARAGRAPH = { compact: "8px", normal: "14px", relaxed: "22px" };

/** Spacing chosen in Settings, as the variables prose.css reads. Set it on any parent of a post body. */
export const proseSpacing = ({ lineSpacing, paragraphSpacing }: Pick<SiteSettings, "lineSpacing" | "paragraphSpacing">) =>
  ({ "--prose-line": LINE[lineSpacing], "--prose-gap": PARAGRAPH[paragraphSpacing] }) as CSSProperties;
