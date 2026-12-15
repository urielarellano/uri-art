import type { Metadata } from "next";
import { DM_Sans, Fraunces, Geist_Mono } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

/** Text: friendly and easy to read. Its optical size axis adjusts letter shapes to the text size. */
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

/**
 * Headings and the site name: a soft serif. Its SOFT (rounded ends) and WONK
 * (leaning letters) settings are set in globals.css; 4d in PLAN.md's font notes
 * keeps these headings with Figtree for text instead.
 */
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT", "WONK"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Uri", template: "%s · Uri" },
  description: "Drawings, paintings and writing.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script adds the `dark` class before React loads, hence suppressHydrationWarning.
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
