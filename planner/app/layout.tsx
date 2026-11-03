import type { Metadata, Viewport } from "next";
import { Caveat, Plus_Jakarta_Sans } from "next/font/google";

import "./globals.css";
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

export const metadata: Metadata = {
  title: `${APP_NAME} — plan your perfect journey`,
  description:
    "An AI travel planner that turns a few preferences into a realistic, safety-aware day-by-day trip.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f1ff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1024" },
  ],
};

const themeScript = `(function(){try{var t=localStorage.getItem("tripwise:theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${jakarta.variable} ${caveat.variable} font-sans antialiased`}>
        <Background />
        <Navbar />
        <div className="relative">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
