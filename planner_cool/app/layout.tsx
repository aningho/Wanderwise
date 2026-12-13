import type { Metadata, Viewport } from "next";
import { Anton, Caveat, DM_Sans } from "next/font/google";

import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { LocalTripsImporter } from "@/components/auth/LocalTripsImporter";
import { PendingDraftSaver } from "@/components/presets/PendingDraftSaver";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { CursorLabel } from "@/components/motion/CursorLabel";
import { IntroLoader } from "@/components/motion/IntroLoader";
import { PageTransition } from "@/components/motion/PageTransition";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { APP_NAME } from "@/lib/appName";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-caveat",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.",
};

export const viewport: Viewport = {
  themeColor: "#FBF3E7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="bg-paper">
      <body
        className={`${dmSans.variable} ${anton.variable} ${caveat.variable} bg-paper font-sans text-ink antialiased`}
      >
        <AuthProvider>
          {/*
            Reveal wrappers start transparent for their entrance. If JavaScript
            never runs, force them visible so no section is ever blank.
          */}
          <noscript>
            <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
          </noscript>

          <SmoothScroll>
            <IntroLoader />
            <PageTransition />
            <CursorLabel />
            <Navbar />
            <LocalTripsImporter />
            <PendingDraftSaver />
            <div className="relative z-[2]">{children}</div>
            <Footer />
          </SmoothScroll>
        </AuthProvider>
      </body>
    </html>
  );
}
