import Script from "next/script";
import { ADSENSE_CLIENT } from "@/lib/site";

/**
 * Loads Google AdSense. Put it only on pages that have real article content (lessons, pattern pages,
 * market guides). Never on the terminal, sign-in, legal, error or other thin pages: AdSense policy
 * forbids ads on pages without enough publisher content. Renders nothing until NEXT_PUBLIC_ADSENSE_CLIENT is set.
 */
export function AdSenseScript() {
  if (!ADSENSE_CLIENT) return null;
  return (
    <Script
      id="adsense"
      async
      strategy="afterInteractive"
      crossOrigin="anonymous"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
    />
  );
}
