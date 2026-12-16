import Link from "next/link";
import type { Block } from "@/lib/learn/types";
import { PATTERN_BY_ID, patternSlug } from "@/lib/learn/patterns";
import { CandleAnatomy } from "./candle-illustration";
import { PatternCard } from "./pattern-card";
import { cn } from "@/lib/cn";

export function LessonBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="flex flex-col gap-4 text-[16px] leading-[1.7]">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return <p key={i}>{b.text}</p>;
          case "h":
            return (
              <h2 key={i} className="mt-4 text-lg font-semibold leading-snug">
                {b.text}
              </h2>
            );
          case "ul":
            return (
              <ul key={i} className="flex list-disc flex-col gap-2 pl-5 marker:text-faint">
                {b.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          case "note":
            return (
              <aside key={i} className={cn("rounded-md border-l-4 bg-panel px-4 py-3 text-[15px] leading-relaxed", b.tone === "warn" ? "border-amber" : "border-accent")}>
                <p className="font-semibold">{b.title}</p>
                <p className="mt-1 text-muted">{b.text}</p>
              </aside>
            );
          case "anatomy":
            return (
              <figure key={i} className="rounded-lg border border-line bg-panel p-3 text-muted">
                <CandleAnatomy />
              </figure>
            );
          case "patterns":
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-2">
                {b.ids.map((id) => (
                  <PatternCard key={id} def={PATTERN_BY_ID[id]} href={`/learn/candlesticks/${patternSlug(id)}`} />
                ))}
              </div>
            );
        }
      })}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-sm text-muted hover:text-ink">
      ← {children}
    </Link>
  );
}
