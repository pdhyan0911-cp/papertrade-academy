import type { Db, Queryable, Row } from "../db";
import { num, numOrNull } from "../db";
import {
  expiryCloseMs,
  expiryLabel,
  isOpenableExpiry,
  marginPerUnit as derivativeMarginPerUnit,
  settlementValue,
  strikeWithinBand,
} from "../market/derivatives";
import { getInstrument } from "../market/instruments";
import { marketStatus, delayMinutes, minutesToClose } from "../market/hours";
import type { FxRates } from "../market/service";
import type { Candle, Instrument, Quote, WalletCurrency } from "../market/types";
import { matchOrder } from "./matching";
import {
  applyFill,
  applySlippage,
  computeFees,
  isValidQuantity,
  leverageFor,
  productsFor,
  roundMoney,
  settlementFees,
  slippageBps,
  toWalletRate,
  unrealizedPnl,
  type PositionState,
  type Product,
  type Side,
} from "./rules";
import type {
  FundsView,
  LedgerRow,
  OrderInput,
  OrderResult,
  OrderRow,
  Portfolio,
  PositionView,
  TradeRow,
} from "./types";

const EPS = 1e-9;
const ORDER_LIFETIME_DAYS = 7;
const MAX_PRICE_DEVIATION = 0.5;

/** Everything the engine needs from the outside world. Tests provide a fake. */
export interface MarketPort {
  getQuote(symbol: string): Promise<Quote>;
  getMinuteCandles(symbol: string): Promise<Candle[]>;
  getFxRates(): Promise<FxRates>;
  /** The underlying's closing price on a date (YYYYMMDD), or null while it is not available yet. Settles contracts. */
  getCloseOn(symbol: string, ymd: string): Promise<number | null>;
  now(): Date;
}

export interface Ctx {
  db: Db;
  market: MarketPort;
}

/* ------------------------------------------------------------------ mapping */

const iso = (v: unknown): string => new Date(v as string | number | Date).toISOString();

function mapOrder(r: Row): OrderRow {
  return {
    id: String(r.id),
    symbol: String(r.symbol),
    side: r.side as Side,
    type: r.type as OrderRow["type"],
    product: r.product as Product,
    quantity: num(r.quantity),
    limitPrice: numOrNull(r.limit_price),
    triggerPrice: numOrNull(r.trigger_price),
    status: r.status as OrderRow["status"],
    filledQuantity: num(r.filled_quantity),
    avgFillPrice: numOrNull(r.avg_fill_price),
    fees: num(r.fees),
    reservedCash: num(r.reserved_cash),
    rejectReason: (r.reject_reason as string | null) ?? null,
    parentOrderId: (r.parent_order_id as string | null) ?? null,
    bracketRole: (r.bracket_role as OrderRow["bracketRole"]) ?? null,
    bracketTarget: numOrNull(r.bracket_target),
    bracketStoploss: numOrNull(r.bracket_stoploss),
    note: (r.note as string | null) ?? null,
    createdAt: iso(r.created_at),
    filledAt: r.filled_at ? iso(r.filled_at) : null,
  };
}

interface PositionRecord extends PositionState {
  symbol: string;
  product: Product;
  openedAt: string;
}

function mapPosition(r: Row): PositionRecord {
  return {
    symbol: String(r.symbol),
    product: r.product as Product,
    quantity: num(r.quantity),
    avgPrice: num(r.avg_price),
    avgFx: num(r.avg_fx) || 1,
    marginBlocked: num(r.margin_blocked),
    openedAt: iso(r.opened_at),
  };
}

/* ----------------------------------------------------------------- prefetch */

interface Prefetch {
  quotes: Record<string, Quote>;
  rates: FxRates;
}

async function prefetch(ctx: Ctx, symbols: string[]): Promise<Prefetch> {
  const quotes: Record<string, Quote> = {};
  await Promise.all(
    [...new Set(symbols)].map(async (s) => {
      try {
        quotes[s] = await ctx.market.getQuote(s);
      } catch {
        /* a missing quote just means that position is valued at cost */
      }
    }),
  );
  return { quotes, rates: await ctx.market.getFxRates() };
}

function walletRate(inst: Instrument, wallet: WalletCurrency, pf: Prefetch): number {
  return toWalletRate(inst.quoteCurrency, wallet, pf.rates);
}

/** Sum of unrealized P&L on margin positions, in wallet currency. */
function marginUnrealized(rows: PositionRecord[], wallet: WalletCurrency, pf: Prefetch): number {
  let total = 0;
  for (const p of rows) {
    if (p.product !== "margin") continue;
    const inst = getInstrument(p.symbol);
    const q = pf.quotes[p.symbol];
    if (!inst || !q) continue;
    total += unrealizedPnl(p, q.price, walletRate(inst, wallet, pf));
  }
  return total;
}

/* --------------------------------------------------------------------- fill */

type FillOutcome =
  | { filled: true; order: OrderRow }
  | { filled: false; reason: string };

/**
 * Margin to block per unit for a fill that opens a contract position, or undefined for everything
 * else (which uses leverage). Needs the underlying's price for short options.
 */
function contractMargin(inst: Instrument, side: Side, price: number, underlyingPrice: number | undefined): number | undefined {
  const d = inst.derivative;
  const u = d ? getInstrument(d.underlying) : undefined;
  if (!d || !u) return undefined;
  return derivativeMarginPerUnit(d, u, side, price, underlyingPrice ?? price);
}

interface FillArgs {
  /** Closing a contract that has expired: no brokerage, only the tax on exercise. */
  settlement?: boolean;
  userId: string;
  wallet: { cash: number; currency: WalletCurrency };
  order: OrderRow;
  inst: Instrument;
  /** Execution price in the instrument's quote currency. */
  price: number;
  fx: number;
  pf: Prefetch;
  now: Date;
}

/**
 * The only place money and positions change. The caller holds the wallet row lock
 * inside a transaction. Nothing is written when the fill is refused.
 */
async function executeFill(q: Queryable, a: FillArgs): Promise<FillOutcome> {
  const { inst, order } = a;
  const posRows = (await q.query(`select * from positions where user_id = $1 for update`, [a.userId])).map(
    mapPosition,
  );
  const own = posRows.find((p) => p.symbol === inst.symbol && p.product === order.product) ?? null;

  let qty = order.quantity;
  const isExitLeg = order.bracketRole === "target" || order.bracketRole === "stoploss";
  if (isExitLeg) {
    const dir = order.side === "sell" ? 1 : -1;
    const have = own ? own.quantity * dir : 0;
    if (have <= EPS) return { filled: false, reason: "Position already closed" };
    qty = Math.min(qty, have);
  }
  if (order.product === "delivery" && order.side === "sell") {
    const have = own?.quantity ?? 0;
    if (have + EPS < qty) return { filled: false, reason: "Insufficient holdings to sell" };
  }

  const lev = leverageFor(inst, order.product);
  const res = applyFill(
    own ? { quantity: own.quantity, avgPrice: own.avgPrice, avgFx: own.avgFx, marginBlocked: own.marginBlocked } : null,
    {
      side: order.side,
      qty,
      price: a.price,
      fx: a.fx,
      product: order.product,
      leverage: lev,
      marginPerUnit: contractMargin(inst, order.side, a.price, a.pf.quotes[inst.symbol]?.underlyingPrice),
    },
  );
  const fees = a.settlement
    ? settlementFees(inst, order.side, qty, a.price)
    : computeFees(inst, order.side, order.product, qty, a.price);
  const feesWallet = roundMoney(fees.total * a.fx);
  const newCash = roundMoney(a.wallet.cash + res.cashDelta - feesWallet);

  // Funds check, only when the fill takes on new exposure or spends cash.
  if (res.openedQty > EPS || res.cashDelta < 0) {
    const others = posRows.filter((p) => !(p.symbol === inst.symbol && p.product === order.product));
    const otherBlocked = others.reduce((s, p) => s + p.marginBlocked, 0);
    const otherUnreal = marginUnrealized(others, a.wallet.currency, a.pf);
    const ownUnreal =
      res.position && order.product === "margin" ? unrealizedPnl(res.position, a.price, a.fx) : 0;
    const reservedRows = await q.query<{ r: unknown }>(
      `select coalesce(sum(reserved_cash), 0) as r from orders where user_id = $1 and status = 'open' and id <> $2`,
      [a.userId, order.id],
    );
    const reservedOthers = num(reservedRows[0]?.r);
    const avail = newCash + otherUnreal + ownUnreal - otherBlocked - (res.position?.marginBlocked ?? 0) - reservedOthers;
    if (avail < -0.005) return { filled: false, reason: "Insufficient funds" };
  }

  // ---- writes
  await q.query(`update wallets set cash = $2, updated_at = now() where user_id = $1`, [a.userId, newCash]);
  if (res.position) {
    await q.query(
      `insert into positions (user_id, symbol, product, quantity, avg_price, avg_fx, margin_blocked)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (user_id, symbol, product) do update set
         quantity = excluded.quantity, avg_price = excluded.avg_price, avg_fx = excluded.avg_fx,
         margin_blocked = excluded.margin_blocked, updated_at = now()`,
      [
        a.userId,
        inst.symbol,
        order.product,
        res.position.quantity,
        res.position.avgPrice,
        res.position.avgFx,
        roundMoney(res.position.marginBlocked),
      ],
    );
  } else {
    await q.query(`delete from positions where user_id = $1 and symbol = $2 and product = $3`, [
      a.userId,
      inst.symbol,
      order.product,
    ]);
  }

  await q.query(
    `insert into trades (user_id, order_id, symbol, side, product, quantity, price, fees, realized_pnl, note, executed_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      a.userId,
      order.id,
      inst.symbol,
      order.side,
      order.product,
      qty,
      a.price,
      feesWallet,
      roundMoney(res.realized),
      order.note,
      a.now,
    ],
  );

  let running = a.wallet.cash;
  const addLedger = async (kind: LedgerRow["kind"], amount: number) => {
    if (Math.abs(amount) < 0.00005) return;
    running = roundMoney(running + amount);
    await q.query(`insert into ledger (user_id, kind, amount, balance_after, ref, created_at) values ($1, $2, $3, $4, $5, $6)`, [
      a.userId,
      kind,
      roundMoney(amount),
      running,
      `${order.side} ${qty} ${inst.ticker}`,
      a.now,
    ]);
  };
  if (order.product === "delivery") await addLedger("trade", res.cashDelta);
  else await addLedger("realized_pnl", res.cashDelta);
  await addLedger("fees", -feesWallet);

  const updated = await q.query(
    `update orders set status = 'complete', filled_quantity = $2, avg_fill_price = $3, fees = $4,
       reserved_cash = 0, filled_at = $5, updated_at = $5 where id = $1 returning *`,
    [order.id, qty, a.price, feesWallet, a.now],
  );
  const done = mapOrder(updated[0]);

  // Bracket entry just filled: attach the target and stop-loss legs.
  if (order.bracketRole === "entry" && order.bracketTarget !== null && order.bracketStoploss !== null) {
    const exitSide: Side = order.side === "buy" ? "sell" : "buy";
    const expires = new Date(a.now.getTime() + ORDER_LIFETIME_DAYS * 86_400_000);
    await q.query(
      `insert into orders (user_id, symbol, side, type, product, quantity, limit_price, status, parent_order_id, bracket_role, expires_at, created_at, updated_at, note)
       values ($1, $2, $3, 'limit', 'margin', $4, $5, 'open', $6, 'target', $7, $8, $8, 'Bracket target')`,
      [a.userId, inst.symbol, exitSide, qty, order.bracketTarget, order.id, expires, a.now],
    );
    await q.query(
      `insert into orders (user_id, symbol, side, type, product, quantity, trigger_price, status, parent_order_id, bracket_role, expires_at, created_at, updated_at, note)
       values ($1, $2, $3, 'stop', 'margin', $4, $5, 'open', $6, 'stoploss', $7, $8, $8, 'Bracket stop-loss')`,
      [a.userId, inst.symbol, exitSide, qty, order.bracketStoploss, order.id, expires, a.now],
    );
  }

  // One leg of a bracket filled: cancel the other (one-cancels-other).
  if (isExitLeg && order.parentOrderId) {
    await q.query(
      `update orders set status = 'cancelled', reserved_cash = 0, reject_reason = 'Other bracket leg executed', updated_at = $3
       where parent_order_id = $1 and status = 'open' and id <> $2`,
      [order.parentOrderId, order.id, a.now],
    );
  }

  return { filled: true, order: done };
}

async function rejectOrder(q: Queryable, orderId: string, reason: string, now: Date, status: "rejected" | "cancelled" = "rejected") {
  const rows = await q.query(
    `update orders set status = $2, reserved_cash = 0, reject_reason = $3, updated_at = $4 where id = $1 returning *`,
    [orderId, status, reason, now],
  );
  return mapOrder(rows[0]);
}

/* -------------------------------------------------------------------- place */

const fail = (code: string, error: string): OrderResult => ({ ok: false, code, error });

function validateInput(inst: Instrument, input: OrderInput, ltp: number, now: Date): OrderResult | null {
  if (!productsFor(inst).includes(input.product)) {
    return fail(
      "bad_product",
      productsFor(inst).length === 1
        ? `${inst.ticker} trades on margin only.`
        : `${inst.ticker} does not support this product.`,
    );
  }
  if (!isValidQuantity(input.quantity, inst.qtyStep)) {
    return fail(
      "bad_quantity",
      inst.derivative ? `Quantity must be a whole number of lots. One lot is ${inst.qtyStep}.` : `Quantity must be a multiple of ${inst.qtyStep}.`,
    );
  }
  if (inst.derivative && !isOpenableExpiry(inst.derivative.market, inst.derivative.expiry, now)) {
    return fail("expired", "This contract has expired or is not listed yet.");
  }
  const needsLimit = input.type === "limit" || input.type === "stop_limit";
  const needsTrigger = input.type === "stop" || input.type === "stop_limit";
  const limit = input.limitPrice ?? null;
  const trigger = input.triggerPrice ?? null;
  if (needsLimit && (limit === null || !(limit > 0) || !Number.isFinite(limit))) {
    return fail("bad_price", "Enter a limit price above zero.");
  }
  if (needsTrigger && (trigger === null || !(trigger > 0) || !Number.isFinite(trigger))) {
    return fail("bad_price", "Enter a trigger price above zero.");
  }
  for (const p of [needsLimit ? limit : null, needsTrigger ? trigger : null]) {
    if (p !== null && Math.abs(p / ltp - 1) > MAX_PRICE_DEVIATION) {
      return fail("price_band", "Price is more than 50% away from the last price.");
    }
  }
  if (needsTrigger && trigger !== null) {
    if (input.side === "sell" && trigger >= ltp) {
      return fail("trigger_hit", "A sell stop-loss trigger must be below the last price.");
    }
    if (input.side === "buy" && trigger <= ltp) {
      return fail("trigger_hit", "A buy stop trigger must be above the last price.");
    }
  }
  if (input.type === "stop_limit" && limit !== null && trigger !== null) {
    if (input.side === "sell" && limit > trigger) return fail("bad_price", "For a sell stop-limit, the limit must be at or below the trigger.");
    if (input.side === "buy" && limit < trigger) return fail("bad_price", "For a buy stop-limit, the limit must be at or above the trigger.");
  }
  if (input.product === "delivery" && input.bracket) {
    return fail("bad_bracket", "Bracket orders need the margin product.");
  }
  if (input.bracket) {
    if (input.type !== "market" && input.type !== "limit") {
      return fail("bad_bracket", "A bracket order starts with a market or limit order.");
    }
    const ref = input.type === "limit" ? (limit ?? ltp) : ltp;
    const { target, stoploss } = input.bracket;
    if (!(target > 0) || !(stoploss > 0)) return fail("bad_bracket", "Enter target and stop-loss prices.");
    if (input.side === "buy" && !(target > ref && stoploss < ref)) {
      return fail("bad_bracket", "For a buy, the target must be above and the stop-loss below the entry price.");
    }
    if (input.side === "sell" && !(target < ref && stoploss > ref)) {
      return fail("bad_bracket", "For a sell, the target must be below and the stop-loss above the entry price.");
    }
  }
  return null;
}

export async function placeOrder(ctx: Ctx, userId: string, input: OrderInput): Promise<OrderResult> {
  const inst = getInstrument(input.symbol);
  if (!inst) return fail("unknown_instrument", "Unknown instrument.");
  if (!inst.tradable) return fail("view_only", `${inst.name} is view-only. You can chart it but not trade it.`);

  const walletRows = await ctx.db.query(`select currency from wallets where user_id = $1`, [userId]);
  if (walletRows.length === 0) return fail("no_account", "Finish setting up your account first.");
  const walletCcy = walletRows[0].currency as WalletCurrency;

  const marginSymbols = (
    await ctx.db.query<{ symbol: string }>(`select symbol from positions where user_id = $1 and product = 'margin'`, [userId])
  ).map((r) => r.symbol);
  const pf = await prefetch(ctx, [inst.symbol, ...marginSymbols]);
  const quote = pf.quotes[inst.symbol];
  if (!quote) return fail("no_price", "No price is available right now. Try again in a minute.");

  const invalid = validateInput(inst, input, quote.price, ctx.market.now());
  if (invalid) return invalid;

  const now = ctx.market.now();
  const status = marketStatus(inst, now);
  const fx = walletRate(inst, walletCcy, pf);
  const qty = input.quantity;

  return ctx.db.tx(async (q): Promise<OrderResult> => {
    const w = await q.query(`select cash from wallets where user_id = $1 for update`, [userId]);
    const cash = num(w[0].cash);
    const posRows = (await q.query(`select * from positions where user_id = $1`, [userId])).map(mapPosition);
    const own = posRows.find((p) => p.symbol === inst.symbol && p.product === input.product) ?? null;

    // Reference price for reservations and for deciding if a limit order is marketable now.
    const refPrice =
      input.type === "limit" || input.type === "stop_limit"
        ? (input.limitPrice as number)
        : input.type === "stop"
          ? (input.triggerPrice as number)
          : quote.price;

    // Quantity that adds exposure (and so needs funds or margin).
    let increasing = qty;
    if (input.product === "delivery" && input.side === "sell") increasing = 0;
    else if (own && Math.sign(own.quantity) !== (input.side === "buy" ? 1 : -1)) {
      increasing = Math.max(0, qty - Math.abs(own.quantity));
    }
    const lev = leverageFor(inst, input.product);
    const estFees = computeFees(inst, input.side, input.product, qty, refPrice).total * fx;
    const mpu = contractMargin(inst, input.side, refPrice, quote.underlyingPrice);
    const needed =
      increasing > 0
        ? input.product === "delivery"
          ? qty * refPrice * fx + estFees
          : increasing * (mpu ?? refPrice / lev) * fx + estFees
        : 0;
    if (increasing > 0 && inst.derivative?.kind === "option" && quote.underlyingPrice !== undefined) {
      if (!strikeWithinBand(inst.derivative.strike as number, quote.underlyingPrice)) {
        return fail("strike_far", "That strike is more than 50% away from the current price. Pick a strike closer to it.");
      }
    }

    const reservedRows = await q.query<{ r: unknown }>(
      `select coalesce(sum(reserved_cash), 0) as r from orders where user_id = $1 and status = 'open'`,
      [userId],
    );
    const blocked = posRows.reduce((s, p) => s + p.marginBlocked, 0);
    const available = cash + marginUnrealized(posRows, walletCcy, pf) - blocked - num(reservedRows[0]?.r);

    const expires = new Date(now.getTime() + ORDER_LIFETIME_DAYS * 86_400_000);
    const reserve = input.type === "market" ? 0 : roundMoney(needed);
    const inserted = await q.query(
      `insert into orders (user_id, symbol, side, type, product, quantity, limit_price, trigger_price, status,
         reserved_cash, bracket_role, bracket_target, bracket_stoploss, expires_at, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9, $10, $11, $12, $13, $14, $14) returning *`,
      [
        userId,
        inst.symbol,
        input.side,
        input.type,
        input.product,
        qty,
        input.limitPrice ?? null,
        input.triggerPrice ?? null,
        reserve,
        input.bracket ? "entry" : null,
        input.bracket?.target ?? null,
        input.bracket?.stoploss ?? null,
        expires,
        now,
      ],
    );
    let order = mapOrder(inserted[0]);

    if (input.type === "market" && !status.open) {
      order = await rejectOrder(q, order.id, "Market is closed. Market orders only work during trading hours.", now);
      return { ok: false, code: "market_closed", error: order.rejectReason!, order };
    }
    if (input.product === "delivery" && input.side === "sell" && (own?.quantity ?? 0) + EPS < qty) {
      order = await rejectOrder(q, order.id, "You do not hold enough to sell. Delivery positions cannot be shorted.", now);
      return { ok: false, code: "no_holdings", error: order.rejectReason!, order };
    }
    if (needed > available + 0.005) {
      order = await rejectOrder(q, order.id, "Insufficient funds for this order.", now);
      return { ok: false, code: "insufficient_funds", error: order.rejectReason!, order };
    }

    // Decide whether it executes right now.
    let execPrice: number | null = null;
    const notionalUsd = qty * quote.price * pf.rates[inst.quoteCurrency];
    const bps = slippageBps(inst, notionalUsd);
    if (input.type === "market") {
      execPrice = applySlippage(quote.price, input.side, bps);
    } else if (input.type === "limit" && status.open) {
      const lim = input.limitPrice as number;
      const marketable = input.side === "buy" ? lim >= quote.price : lim <= quote.price;
      if (marketable) {
        const slipped = applySlippage(quote.price, input.side, bps);
        execPrice = input.side === "buy" ? Math.min(lim, slipped) : Math.max(lim, slipped);
      }
    }

    if (execPrice === null) {
      return {
        ok: true,
        order,
        message: status.open ? "Order placed and waiting for your price." : "Market is closed. Order queued until it opens.",
      };
    }

    const out = await executeFill(q, {
      userId,
      wallet: { cash, currency: walletCcy },
      order,
      inst,
      price: execPrice,
      fx,
      pf,
      now,
    });
    if (!out.filled) {
      order = await rejectOrder(q, order.id, out.reason + ".", now);
      return { ok: false, code: "rejected", error: order.rejectReason!, order };
    }
    return { ok: true, order: out.order, message: `Order executed at ${(out.order.avgFillPrice ?? 0).toFixed(inst.decimals)}.` };
  });
}

/* ------------------------------------------------------------------- cancel */

export async function cancelOrder(ctx: Ctx, userId: string, orderId: string): Promise<OrderResult> {
  const rows = await ctx.db.query(
    `update orders set status = 'cancelled', reserved_cash = 0, reject_reason = 'Cancelled by you', updated_at = $3
     where id = $1 and user_id = $2 and status = 'open' returning *`,
    [orderId, userId, ctx.market.now()],
  );
  if (rows.length === 0) return fail("not_open", "That order is not open, so it cannot be cancelled.");
  return { ok: true, order: mapOrder(rows[0]), message: "Order cancelled." };
}

/* --------------------------------------------------------- process open orders */

export interface ProcessSummary {
  checked: number;
  filled: number;
  cancelled: number;
  rejected: number;
}

export async function processOpenOrders(ctx: Ctx, opts: { userId?: string } = {}): Promise<ProcessSummary> {
  const now = ctx.market.now();
  const summary: ProcessSummary = { checked: 0, filled: 0, cancelled: 0, rejected: 0 };
  const userClause = opts.userId ? "and user_id = $2" : "";
  const userParams = opts.userId ? [opts.userId] : [];

  const expired = await ctx.db.query(
    `update orders set status = 'cancelled', reserved_cash = 0, reject_reason = 'Expired', updated_at = $1
     where status = 'open' and expires_at is not null and expires_at < $1 ${userClause} returning id`,
    [now, ...userParams],
  );
  summary.cancelled += expired.length;

  const rows = await ctx.db.query(
    `select * from orders where status = 'open' ${userClause.replace("$2", "$1")} order by created_at asc limit 1000`,
    userParams,
  );
  const bySymbol = new Map<string, Array<Row>>();
  for (const r of rows) {
    const list = bySymbol.get(String(r.symbol)) ?? [];
    list.push(r);
    bySymbol.set(String(r.symbol), list);
  }

  for (const [symbol, group] of bySymbol) {
    const inst = getInstrument(symbol);
    if (!inst) continue;
    if (!marketStatus(inst, now).open) continue;

    let candles: Candle[] = [];
    let quote: Quote;
    try {
      [candles, quote] = await Promise.all([ctx.market.getMinuteCandles(symbol), ctx.market.getQuote(symbol)]);
    } catch {
      continue; // no data right now; try again on the next run
    }
    const delaySec = delayMinutes(inst) * 60;

    for (const raw of group) {
      summary.checked++;
      try {
        const order = mapOrder(raw);
        const userId = String(raw.user_id);

        // Bracket exit legs only make sense while there is a position to exit.
        if (order.bracketRole === "target" || order.bracketRole === "stoploss") {
          const pos = await ctx.db.query(
            `select quantity from positions where user_id = $1 and symbol = $2 and product = 'margin'`,
            [userId, symbol],
          );
          const have = pos[0] ? num(pos[0].quantity) * (order.side === "sell" ? 1 : -1) : 0;
          if (have <= EPS) {
            await rejectOrder(ctx.db, order.id, "Position already closed", now, "cancelled");
            summary.cancelled++;
            continue;
          }
        }

        const createdSec = Math.floor(new Date(order.createdAt).getTime() / 1000);
        const refSec = Math.floor((createdSec - delaySec) / 60) * 60;
        let window = candles.filter((c) => c.time >= refSec);
        if (window.length === 0) {
          // No candles since placement: judge by the latest visible price only.
          window = [{ time: quote.asOf, open: quote.price, high: quote.price, low: quote.price, close: quote.price, volume: 0 }];
          if (createdSec > quote.asOf + delaySec) window = [];
        }
        const m = matchOrder(
          { side: order.side, type: order.type, limitPrice: order.limitPrice, triggerPrice: order.triggerPrice },
          window,
        );
        if (!m) continue;

        const marginSymbols = (
          await ctx.db.query<{ symbol: string }>(
            `select symbol from positions where user_id = $1 and product = 'margin'`,
            [userId],
          )
        ).map((r) => r.symbol);
        const pf = await prefetch(ctx, [symbol, ...marginSymbols]);

        const outcome = await ctx.db.tx(async (q) => {
          const w = await q.query(`select cash, currency from wallets where user_id = $1 for update`, [userId]);
          const fresh = await q.query(`select * from orders where id = $1 for update`, [order.id]);
          if (!fresh[0] || fresh[0].status !== "open") return null;
          const wallet = { cash: num(w[0].cash), currency: w[0].currency as WalletCurrency };
          const fx = walletRate(inst, wallet.currency, pf);
          let price = m.fillPrice;
          if (m.market) {
            const bps = slippageBps(inst, order.quantity * price * pf.rates[inst.quoteCurrency]);
            price = applySlippage(price, order.side, bps);
          }
          const out = await executeFill(q, { userId, wallet, order: mapOrder(fresh[0]), inst, price, fx, pf, now });
          if (!out.filled) {
            const status = out.reason === "Position already closed" ? "cancelled" : "rejected";
            await rejectOrder(q, order.id, out.reason, now, status);
            return status;
          }
          return "filled" as const;
        });
        if (outcome === "filled") summary.filled++;
        else if (outcome === "cancelled") summary.cancelled++;
        else if (outcome === "rejected") summary.rejected++;
      } catch (err) {
        console.error("processOpenOrders: order failed", raw.id, err);
      }
    }
  }
  return summary;
}

/**
 * Auto square-off for leveraged equity positions shortly before the session ends,
 * like Indian intraday products. Crypto, forex and commodities carry over.
 */
export async function squareOffMarginPositions(
  ctx: Ctx,
  opts: { minutesBeforeClose?: number } = {},
): Promise<{ closed: number }> {
  const now = ctx.market.now();
  const threshold = opts.minutesBeforeClose ?? 10;
  const rows = await ctx.db.query(
    `select p.*, w.currency as wallet_currency, w.cash from positions p join wallets w on w.user_id = p.user_id where p.product = 'margin'`,
  );
  let closed = 0;
  for (const r of rows) {
    const inst = getInstrument(String(r.symbol));
    if (!inst || (inst.class !== "equity_in" && inst.class !== "equity_us")) continue;
    const left = minutesToClose(inst.exchange, now);
    if (left === null || left > threshold) continue;
    try {
      const userId = String(r.user_id);
      const walletCcy = r.wallet_currency as WalletCurrency;
      const pf = await prefetch(ctx, [inst.symbol]);
      const quote = pf.quotes[inst.symbol];
      if (!quote) continue;
      const qtyOpen = num(r.quantity);
      const side: Side = qtyOpen > 0 ? "sell" : "buy";
      await ctx.db.tx(async (q) => {
        const w = await q.query(`select cash from wallets where user_id = $1 for update`, [userId]);
        const fresh = await q.query(
          `select quantity from positions where user_id = $1 and symbol = $2 and product = 'margin'`,
          [userId, inst.symbol],
        );
        if (!fresh[0]) return;
        const qty = Math.abs(num(fresh[0].quantity));
        const ins = await q.query(
          `insert into orders (user_id, symbol, side, type, product, quantity, status, note, created_at, updated_at)
           values ($1, $2, $3, 'market', 'margin', $4, 'open', 'Auto square-off', $5, $5) returning *`,
          [userId, inst.symbol, side, qty, now],
        );
        const bps = slippageBps(inst, qty * quote.price * pf.rates[inst.quoteCurrency]);
        const out = await executeFill(q, {
          userId,
          wallet: { cash: num(w[0].cash), currency: walletCcy },
          order: mapOrder(ins[0]),
          inst,
          price: applySlippage(quote.price, side, bps),
          fx: walletRate(inst, walletCcy, pf),
          pf,
          now,
        });
        if (out.filled) {
          closed++;
          await q.query(
            `update orders set status = 'cancelled', reserved_cash = 0, reject_reason = 'Position squared off', updated_at = $2
             where user_id = $1 and symbol = $3 and status = 'open' and bracket_role in ('target', 'stoploss')`,
            [userId, now, inst.symbol],
          );
        } else {
          await rejectOrder(q, String(ins[0].id), out.reason, now);
        }
      });
    } catch (err) {
      console.error("squareOff failed", r.symbol, err);
    }
  }
  return { closed };
}

/* ----------------------------------------------------------- contract expiry */

/** The underlying's delayed feed needs 15 minutes to show its close, so settle a little after that. */
const SETTLE_DELAY_MIN = 20;

/**
 * Cash-settles contracts that have expired: each open position is closed at the settlement value
 * (the underlying's closing price on the expiry date, or the intrinsic value of an option), the
 * profit or loss is realised, margin is released and orders still waiting on the contract are
 * cancelled. If the close is not available yet, the position stays and the next run tries again.
 */
export async function settleExpiredContracts(
  ctx: Ctx,
): Promise<{ settled: number; pending: number; cancelledOrders: number }> {
  const now = ctx.market.now();
  const summary = { settled: 0, pending: 0, cancelledOrders: 0 };

  const waiting = await ctx.db.query(`select id, symbol from orders where status = 'open' and (symbol like 'OPT~%' or symbol like 'FUT~%')`);
  for (const o of waiting) {
    const d = getInstrument(String(o.symbol))?.derivative;
    if (!d || now.getTime() < expiryCloseMs(d.market, d.expiry)) continue;
    await rejectOrder(ctx.db, String(o.id), "The contract expired", now, "cancelled");
    summary.cancelledOrders++;
  }

  const rows = await ctx.db.query(
    `select p.user_id, p.symbol, w.currency as wallet_currency
       from positions p join wallets w on w.user_id = p.user_id
      where p.symbol like 'OPT~%' or p.symbol like 'FUT~%'`,
  );
  const closes = new Map<string, number | null>();
  for (const r of rows) {
    const inst = getInstrument(String(r.symbol));
    const d = inst?.derivative;
    if (!inst || !d) continue;
    if (now.getTime() < expiryCloseMs(d.market, d.expiry) + SETTLE_DELAY_MIN * 60_000) continue;

    const key = `${d.underlying}|${d.expiry}`;
    if (!closes.has(key)) closes.set(key, await ctx.market.getCloseOn(d.underlying, d.expiry).catch(() => null));
    const spot = closes.get(key) ?? null;
    if (spot === null) {
      summary.pending++;
      continue;
    }
    const value = settlementValue(d, spot);
    const userId = String(r.user_id);
    const walletCcy = r.wallet_currency as WalletCurrency;
    try {
      const rates = await ctx.market.getFxRates();
      const pf: Prefetch = { quotes: {}, rates };
      await ctx.db.tx(async (q) => {
        const w = await q.query(`select cash from wallets where user_id = $1 for update`, [userId]);
        const fresh = await q.query(`select quantity from positions where user_id = $1 and symbol = $2 and product = 'margin'`, [userId, inst.symbol]);
        if (!fresh[0]) return;
        const held = num(fresh[0].quantity);
        const side: Side = held > 0 ? "sell" : "buy";
        const note = `Expired ${expiryLabel(d.expiry)}. Cash-settled: the underlying closed at ${spot}`;
        const ins = await q.query(
          `insert into orders (user_id, symbol, side, type, product, quantity, status, note, created_at, updated_at)
           values ($1, $2, $3, 'market', 'margin', $4, 'open', $5, $6, $6) returning *`,
          [userId, inst.symbol, side, Math.abs(held), note, now],
        );
        const out = await executeFill(q, {
          userId,
          wallet: { cash: num(w[0].cash), currency: walletCcy },
          order: mapOrder(ins[0]),
          inst,
          price: value,
          fx: walletRate(inst, walletCcy, pf),
          pf,
          now,
          settlement: true,
        });
        if (!out.filled) {
          await rejectOrder(q, String(ins[0].id), out.reason, now);
          return;
        }
        summary.settled++;
        await q.query(
          `update orders set status = 'cancelled', reserved_cash = 0, reject_reason = 'The contract expired', updated_at = $3
            where user_id = $1 and symbol = $2 and status = 'open'`,
          [userId, inst.symbol, now],
        );
      });
    } catch (err) {
      console.error("settleExpiredContracts failed", r.symbol, err);
    }
  }
  return summary;
}

/* ---------------------------------------------------------------- portfolio */

export async function getPortfolio(ctx: Ctx, userId: string): Promise<Portfolio | null> {
  const w = await ctx.db.query(`select * from wallets where user_id = $1`, [userId]);
  if (w.length === 0) return null;
  const wallet = { cash: num(w[0].cash), currency: w[0].currency as WalletCurrency, start: num(w[0].starting_balance) };

  const rows = (await ctx.db.query(`select * from positions where user_id = $1 order by symbol`, [userId])).map(mapPosition);
  const pf = await prefetch(ctx, rows.map((r) => r.symbol));
  const reservedRows = await ctx.db.query<{ r: unknown }>(
    `select coalesce(sum(reserved_cash), 0) as r from orders where user_id = $1 and status = 'open'`,
    [userId],
  );

  const positions: PositionView[] = [];
  const holdings: PositionView[] = [];
  let holdingsValue = 0;
  let unrealized = 0;
  let marginUsed = 0;
  let dayPnl = 0;

  for (const p of rows) {
    const inst = getInstrument(p.symbol);
    const q = pf.quotes[p.symbol];
    if (!inst) continue;
    const fxNow = walletRate(inst, wallet.currency, pf);
    const ltp = q?.price ?? p.avgPrice;
    const prevClose = q?.prevClose ?? ltp;
    const invested = Math.abs(p.quantity) * p.avgPrice * p.avgFx;
    const pnl = unrealizedPnl(p, ltp, fxNow);
    const view: PositionView = {
      symbol: p.symbol,
      product: p.product,
      quantity: p.quantity,
      avgPrice: p.avgPrice,
      ltp,
      prevClose,
      quoteCurrency: inst.quoteCurrency,
      invested: roundMoney(invested),
      value: roundMoney(Math.abs(p.quantity) * ltp * fxNow),
      pnl: roundMoney(pnl),
      pnlPct: invested > 0 ? (pnl / invested) * 100 : 0,
      dayChange: roundMoney(p.quantity * (ltp - prevClose) * fxNow),
      marginBlocked: p.marginBlocked,
      openedAt: p.openedAt,
    };
    dayPnl += view.dayChange;
    if (p.product === "delivery") {
      holdings.push(view);
      holdingsValue += view.value;
    } else {
      positions.push(view);
      unrealized += pnl;
      marginUsed += p.marginBlocked;
    }
  }

  const reserved = num(reservedRows[0]?.r);
  const equity = roundMoney(wallet.cash + holdingsValue + unrealized);
  const funds: FundsView = {
    currency: wallet.currency,
    startingBalance: wallet.start,
    cash: wallet.cash,
    marginUsed: roundMoney(marginUsed),
    reserved: roundMoney(reserved),
    available: roundMoney(wallet.cash + unrealized - marginUsed - reserved),
    holdingsValue: roundMoney(holdingsValue),
    unrealized: roundMoney(unrealized),
    equity,
    totalPnl: roundMoney(equity - wallet.start),
    totalReturnPct: wallet.start > 0 ? ((equity - wallet.start) / wallet.start) * 100 : 0,
    dayPnl: roundMoney(dayPnl),
  };

  // Cache equity for the leaderboard and keep a throttled equity curve.
  const now = ctx.market.now();
  await ctx.db.query(`update wallets set equity = $2, equity_at = $3 where user_id = $1`, [userId, equity, now]);
  const last = await ctx.db.query<{ taken_at: unknown }>(
    `select taken_at from equity_snapshots where user_id = $1 order by taken_at desc limit 1`,
    [userId],
  );
  if (!last[0] || now.getTime() - new Date(last[0].taken_at as string).getTime() > 15 * 60_000) {
    await ctx.db.query(`insert into equity_snapshots (user_id, taken_at, equity) values ($1, $2, $3) on conflict do nothing`, [
      userId,
      now,
      equity,
    ]);
  }

  return { funds, positions, holdings, asOf: now.toISOString() };
}

/* ----------------------------------------------------------------- listings */

export async function listOrders(
  db: Db,
  userId: string,
  opts: { open?: boolean; limit?: number } = {},
): Promise<OrderRow[]> {
  const rows = await db.query(
    `select * from orders where user_id = $1 ${opts.open ? "and status = 'open'" : ""}
     order by created_at desc limit $2`,
    [userId, opts.limit ?? 100],
  );
  return rows.map(mapOrder);
}

export async function listTrades(db: Db, userId: string, limit = 200): Promise<TradeRow[]> {
  const rows = await db.query(`select * from trades where user_id = $1 order by executed_at desc limit $2`, [userId, limit]);
  return rows.map((r) => ({
    id: String(r.id),
    orderId: (r.order_id as string | null) ?? null,
    symbol: String(r.symbol),
    side: r.side as Side,
    product: r.product as Product,
    quantity: num(r.quantity),
    price: num(r.price),
    fees: num(r.fees),
    realizedPnl: num(r.realized_pnl),
    note: (r.note as string | null) ?? null,
    executedAt: iso(r.executed_at),
  }));
}

export async function listLedger(db: Db, userId: string, limit = 200): Promise<LedgerRow[]> {
  const rows = await db.query(`select * from ledger where user_id = $1 order by id desc limit $2`, [userId, limit]);
  return rows.map((r) => ({
    id: num(r.id),
    kind: r.kind as LedgerRow["kind"],
    amount: num(r.amount),
    balanceAfter: num(r.balance_after),
    ref: (r.ref as string | null) ?? null,
    createdAt: iso(r.created_at),
  }));
}
