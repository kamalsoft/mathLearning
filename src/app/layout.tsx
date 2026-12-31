import type { Metadata } from "next";
import "./globals.css";
import SiteHeader from "@/components/brand/SiteHeader";
import SiteFooter from "@/components/brand/SiteFooter";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, SOFTWARE_JSON_LD, WEBSITE_JSON_LD } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  keywords: ["Trachtenberg", "mental math", "arithmetic practice"],
  openGraph: { type: "website", title: SITE_NAME, description: SITE_DESCRIPTION, siteName: SITE_NAME, locale: "en_US" },
  twitter: { card: "summary", title: SITE_NAME, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
};

// Runs before first paint: sets data-theme from the stored choice. No choice means light; "system" follows prefers-color-scheme.
// Mirrors src/lib/theme.ts (resolveTheme); keep the two in step.
const themeScript = `(function () {
  var root = document.documentElement, mq = window.matchMedia("(prefers-color-scheme: dark)");
  function choice() { try { var v = localStorage.getItem("mma_theme"); return v === "dark" || v === "system" ? v : "light"; } catch (e) { return "light"; } }
  function apply() { var c = choice(); root.dataset.theme = c === "system" ? (mq.matches ? "dark" : "light") : c; }
  apply();
  mq.addEventListener("change", function () { if (choice() === "system") apply(); });
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <SiteHeader />
        <div className="flex flex-1 flex-col">{children}</div>
        <SiteFooter />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: WEBSITE_JSON_LD }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SOFTWARE_JSON_LD }} />
      </body>
    </html>
  );
}
