import type { Metadata } from "next";
import { FeedbackProvider } from "@ctcd/ui/feedback";
import { ThemeScript } from "@ctcd/ui/ThemeScript";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

// Everything in the admin is per-user and live; never prerender.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <FeedbackProvider>{children}</FeedbackProvider>
      </body>
    </html>
  );
}
