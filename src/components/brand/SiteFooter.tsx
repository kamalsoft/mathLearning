import Link from "next/link";
import Logo from "@/components/brand/Logo";

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Logo />
          <p className="text-sm">Learn Trachtenberg mental math step by step.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-3 text-sm">
          <Link
            href="/help"
            className="inline-flex min-h-10 items-center rounded-md underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]"
          >
            Help &amp; FAQ
          </Link>
          <span>© {new Date().getFullYear()} Mental Math Atelier</span>
        </nav>
      </div>
    </footer>
  );
}
