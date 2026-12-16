import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LocaleToggle } from "@/components/locale-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="paper-grid min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex max-w-md flex-col px-5 pb-16 pt-4">{children}</main>
    </div>
  );
}
