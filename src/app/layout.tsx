import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mental Math Atelier",
  description: "Trachtenberg mental math studio: learn, practice, report.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
