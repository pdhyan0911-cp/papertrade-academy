import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-sans/latin-ext-400.css";
import "@fontsource/ibm-plex-sans/latin-ext-500.css";
import "@fontsource/ibm-plex-sans/latin-ext-600.css";
import "@fontsource/ibm-plex-sans-devanagari/devanagari-400.css";
import "@fontsource/ibm-plex-sans-devanagari/devanagari-500.css";
import "@fontsource/ibm-plex-sans-devanagari/devanagari-600.css";
import "@fontsource/ibm-plex-sans-devanagari/devanagari-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./globals.css";
import { Providers } from "@/components/providers";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://papertrade-academy.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "PaperTrade Academy: practice trading with virtual money",
    template: "%s | PaperTrade Academy",
  },
  description:
    "Free paper trading simulator. Practice stocks, crypto, forex and options with virtual money on delayed real market prices. No real money, no risk.",
  applicationName: "PaperTrade Academy",
  keywords: [
    "paper trading",
    "virtual trading",
    "stock market simulator",
    "learn trading",
    "NSE paper trading",
    "crypto paper trading",
  ],
  openGraph: {
    type: "website",
    siteName: "PaperTrade Academy",
    title: "PaperTrade Academy: practice trading with virtual money",
    description:
      "Practice stocks, crypto, forex and options with virtual money on delayed real prices.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1623",
};

// Runs before first paint so the saved theme never flashes.
const themeScript = `(function(){try{var t=localStorage.getItem('pt_theme');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:'dark';var l=localStorage.getItem('pt_locale');if(l==='hi')document.documentElement.lang='hi'}catch(e){document.documentElement.dataset.theme='dark'}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
