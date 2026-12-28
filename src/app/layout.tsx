import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mental Math Atelier",
  description: "Trachtenberg mental math studio: learn, practice, report.",
};

// Runs before first paint: sets data-theme from the stored choice; "system" follows prefers-color-scheme.
// Mirrors src/lib/theme.ts (resolveTheme); keep the two in step.
const themeScript = `(function () {
  var root = document.documentElement, mq = window.matchMedia("(prefers-color-scheme: dark)");
  function choice() { try { var v = localStorage.getItem("mma_theme"); return v === "light" || v === "dark" ? v : "system"; } catch (e) { return "system"; } }
  function apply() { var c = choice(); root.dataset.theme = c === "system" ? (mq.matches ? "dark" : "light") : c; }
  apply();
  mq.addEventListener("change", function () { if (choice() === "system") apply(); });
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
