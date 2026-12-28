"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/brand/Logo";

// Slim top bar above every page. Help & FAQ is hidden on /help itself.
export default function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-[var(--border)] bg-[var(--bg)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1">
        <Link
          href="/"
          aria-label="Mental Math Atelier home"
          className="inline-flex min-h-10 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
        >
          <Logo />
        </Link>
        {pathname !== "/help" && (
          <Link href="/help" className="btn inline-flex min-h-10 items-center">Help &amp; FAQ</Link>
        )}
      </div>
    </header>
  );
}
