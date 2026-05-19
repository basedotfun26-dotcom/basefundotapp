import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Providers } from "./providers";
import { TopNav } from "@/components/TopNav";
import { TickerStrip } from "@/components/TickerStrip";
import { MarketsSidebar } from "@/components/MarketsSidebar";
import { ActivityRail } from "@/components/ActivityRail";
import { StatusBar } from "@/components/StatusBar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://basefun.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "basefun — Launch coins backed by Avantis perps",
  description:
    "A bonding-curve token launchpad on Base. Every token is paired with a real Avantis perpetual position.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/basefun-logo.png", type: "image/png", sizes: "any" },
    ],
    shortcut: "/favicon.svg",
    apple: "/basefun-logo.png",
  },
  openGraph: {
    title: "basefun — Launch coins backed by Avantis perps",
    description: "Bonding-curve launchpad on Base, backed by real Avantis perpetual positions.",
    type: "website",
    images: [{ url: "/basefun-logo.png", width: 911, height: 911, alt: "basefun" }],
  },
  twitter: {
    card: "summary",
    title: "basefun",
    description: "Launch coins backed by Avantis perps on Base.",
    images: ["/basefun-logo.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#1500FF",
  width: "device-width",
  initialScale: 1,
  // Honor iOS safe areas (notch / dynamic island / home indicator).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`${inter.variable} ${mono.variable} notranslate`}>
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body className="min-h-screen bg-[#04050a] text-white antialiased">
        <Providers>
          {/* Top: nav + ticker */}
          <TopNav />
          <TickerStrip />

          {/* Body: 3-column layout. Sidebars hide on small viewports
              (see MarketsSidebar / ActivityRail). main grows to fill space. */}
          <div className="flex">
            <MarketsSidebar />
            <main className="flex-1 min-w-0 px-3 sm:px-5 md:px-6 py-4 sm:py-6 max-w-full overflow-x-hidden">
              {children}
            </main>
            <ActivityRail />
          </div>

          <StatusBar />
        </Providers>
      </body>
    </html>
  );
}
