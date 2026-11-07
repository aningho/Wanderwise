import type { Metadata, Viewport } from "next";
import { Caveat, Plus_Jakarta_Sans } from "next/font/google";

import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { LocalTripsImporter } from "@/components/auth/LocalTripsImporter";
import { Background } from "@/components/layout/Background";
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

const siteDescription =
  "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.";

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description: siteDescription,
  icons: { icon: "/icon.svg" },
  openGraph: {
    title: `${APP_NAME} — plan your perfect journey`,
    description: siteDescription,
    siteName: APP_NAME,
    type: "website",
  },
  twitter: {
    card: "summary",
    title: `${APP_NAME} — plan your perfect journey`,
    description: siteDescription,
  },
};

export const viewport: Viewport = {
  themeColor: "#f4f1ff",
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
          <Background />
          <Navbar />
          <LocalTripsImporter />
          <div className="relative">{children}</div>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
