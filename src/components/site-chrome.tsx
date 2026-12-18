import Link from "next/link";
import { Logo } from "@/components/logo";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { T } from "@/components/t";
import { buttonClass } from "@/components/ui";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Logo />
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main">
          <Link href="/learn" className="rounded-md px-2.5 py-2 text-sm text-muted hover:text-ink max-[440px]:hidden">
            <T k="nav.learn" />
          </Link>
          <Link href="/login" className="hidden rounded-md px-2.5 py-2 text-sm text-muted hover:text-ink sm:block">
            <T k="nav.login" />
          </Link>
          <Link href="/signup" className={buttonClass("primary", "sm")}>
            <T k="nav.signup" />
          </Link>
          <LocaleToggle />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-[13px] text-muted sm:px-5">
        <p>
          <T k="learn.footer.notice" />
        </p>
        <nav className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Footer">
          <Link href="/learn" className="hover:text-ink">
            <T k="nav.learn" />
          </Link>
          <Link href="/markets" className="hover:text-ink">
            <T k="nav.markets" />
          </Link>
          <Link href="/calendar" className="hover:text-ink">
            <T k="cal.nav" />
          </Link>
          <Link href="/about" className="hover:text-ink">
            <T k="footer.about" />
          </Link>
          <Link href="/terms" className="hover:text-ink">
            <T k="footer.terms" />
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            <T k="footer.privacy" />
          </Link>
          <Link href="/risk-disclosure" className="hover:text-ink">
            <T k="footer.risk" />
          </Link>
        </nav>
      </div>
    </footer>
  );
}
