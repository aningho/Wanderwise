import type { Metadata, Viewport } from "next";
import { Caveat, Plus_Jakarta_Sans } from "next/font/google";

import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { LocalTripsImporter } from "@/components/auth/LocalTripsImporter";
import { Aurora } from "@/components/wander";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { APP_NAME } from "@/lib/appName";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-caveat",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.",
};

export const viewport: Viewport = {
  themeColor: "#DCEBFF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className={`${jakarta.variable} ${caveat.variable} font-sans antialiased`}>
        <AuthProvider>
          {/*
            Scroll-reveal sections start transparent for the fade-in. If
            JavaScript never runs, force them visible so the page is still
            readable instead of showing blank sections.
          */}
          <noscript>
            <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
          </noscript>
          <Aurora />
          <Navbar />
          <LocalTripsImporter />
          <div className="relative">{children}</div>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
