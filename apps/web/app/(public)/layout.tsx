import type { Metadata } from "next";
import { env } from "@ctcd/core/env";
import { ThemeScript } from "@ctcd/ui/ThemeScript";
import { proseSpacing } from "@ctcd/ui/spacing";
import { JapaneseFont } from "@/components/JapaneseFont";
import { getSettings } from "@/lib/data";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

// Pages render per request (they read the session cookie); database reads are cached in
// lib/data.ts. This also means `next build` never needs a database.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await getSettings();
  return {
    metadataBase: new URL(env.webUrl),
    title: { default: site.name, template: `%s · ${site.name}` },
    description: site.description,
    alternates: { types: { "application/rss+xml": "/rss.xml" } },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { site } = await getSettings();
  return (
    <html lang={site.defaultLang} data-theme={site.defaultTheme} className={fontVariables} style={proseSpacing(site)} suppressHydrationWarning>
      <head>
        <ThemeScript fallback={site.defaultTheme} />
      </head>
      <body>{children}<JapaneseFont /></body>
    </html>
  );
}
