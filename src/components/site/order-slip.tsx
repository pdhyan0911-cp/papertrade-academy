import { T } from "@/components/t";
import { formatMoney } from "@/lib/format";
import { applySlippage, computeFees, slippageBps } from "@/lib/engine/rules";
import { getInstrument } from "@/lib/market/instruments";

/**
 * A sample order, computed with the same fee and slippage functions the
 * terminal uses, so the slip on the home page cannot drift from the product.
 */
function sample() {
  const inst = getInstrument("NSE:RELIANCE")!;
  const qty = 10;
  const quote = 1700;
  const usdPerInr = 1 / 85; // illustrative only
  const bps = slippageBps(inst, qty * quote * usdPerInr);
  const fill = applySlippage(quote, "buy", bps);
  const fees = computeFees(inst, "buy", "delivery", qty, fill);
  return { inst, qty, quote, fill, fees, total: fill * qty + fees.total };
}

export function OrderSlip() {
  const s = sample();
  const rows: Array<[string, string]> = [
    ["Order", `Buy ${s.qty} × ${s.inst.ticker} (NSE)`],
    ["Type", "Market, delivery"],
    ["Price seen", `${formatMoney(s.quote, "INR")} (15 min late)`],
    ["Filled at", formatMoney(s.fill, "INR")],
    ["Taxes and fees", formatMoney(s.fees.total, "INR")],
    ["Cash used", formatMoney(s.total, "INR")],
  ];
  return (
    <figure className="relative mx-auto w-full max-w-sm">
      <div className="relative rotate-0 rounded-sm border border-dashed border-line bg-panel px-5 pb-6 pt-5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)] sm:-rotate-1">
        <div className="flex items-baseline justify-between border-b border-dashed border-line pb-3">
          <span className="text-[13px] font-semibold tracking-wide">Paper order slip</span>
          <span className="text-xs text-faint">Example</span>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 font-mono text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted">{k}</dt>
              <dd className="num text-right">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 border-t border-dashed border-line pt-3 font-mono text-[13px]">
          <span className="text-muted">Status </span>
          <span className="text-up">Filled in simulation</span>
        </p>
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-3 right-3 -rotate-6 rounded-sm border-2 border-amber px-2 py-1 text-[13px] font-bold uppercase tracking-wider text-amber opacity-90"
        >
          Paper money
        </span>
      </div>
      <figcaption className="mt-5 text-center text-[13px] text-muted sm:mt-6">
        <T k="site.slip.caption" />
      </figcaption>
    </figure>
  );
}

