import Link from "next/link";
import { cn } from "@/lib/cn";
import type { PatternDef } from "@/lib/learn/patterns";
import { T } from "@/components/t";
import { CandleIllustration } from "./candle-illustration";
import type { MsgKey } from "@/lib/i18n";

export const biasKey = (b: PatternDef["bias"]): MsgKey => `learn.bias.${b}` as MsgKey;

export function BiasTag({ bias }: { bias: PatternDef["bias"] }) {
  const mark = bias === "bullish" ? "▲" : bias === "bearish" ? "▼" : "◆";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium",
        bias === "bullish" && "bg-up-bg text-up",
        bias === "bearish" && "bg-down-bg text-down",
        bias === "neutral" && "bg-raised text-muted",
      )}
    >
      <span aria-hidden>{mark}</span>
      <T k={biasKey(bias)} />
    </span>
  );
}

export function PatternCard({ def, href }: { def: PatternDef; href: string }) {
  const from = def.exampleAt - (def.span - 1);
  return (
    <Link href={href} className="group flex flex-col gap-2 rounded-lg border border-line bg-panel p-3 transition-colors hover:border-accent">
      <CandleIllustration candles={def.example} highlight={[from, def.exampleAt]} label={`${def.name}: example chart`} height={120} />
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold group-hover:text-accent">{def.name}</h3>
        <BiasTag bias={def.bias} />
      </div>
      <p className="text-[13px] leading-snug text-muted">{def.summary}</p>
    </Link>
  );
}
