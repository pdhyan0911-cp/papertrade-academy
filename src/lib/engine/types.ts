import type { OrderType, Product, Side } from "./rules";
import type { QuoteCurrency, WalletCurrency } from "../market/types";

export type OrderStatus = "open" | "complete" | "cancelled" | "rejected";
export type BracketRole = "entry" | "target" | "stoploss";

export interface OrderRow {
  id: string;
  symbol: string;
  side: Side;
  type: OrderType;
  product: Product;
  quantity: number;
  limitPrice: number | null;
  triggerPrice: number | null;
  status: OrderStatus;
  filledQuantity: number;
  avgFillPrice: number | null;
  fees: number;
  reservedCash: number;
  rejectReason: string | null;
  parentOrderId: string | null;
  bracketRole: BracketRole | null;
  bracketTarget: number | null;
  bracketStoploss: number | null;
  note: string | null;
  createdAt: string;
  filledAt: string | null;
}

export interface OrderInput {
  symbol: string;
  side: Side;
  type: OrderType;
  product: Product;
  quantity: number;
  limitPrice?: number | null;
  triggerPrice?: number | null;
  /** Bracket: absolute target and stop-loss prices, attached to the entry. */
  bracket?: { target: number; stoploss: number } | null;
}

export type OrderResult =
  | { ok: true; order: OrderRow; message: string }
  | { ok: false; code: string; error: string; order?: OrderRow };

export interface TradeRow {
  id: string;
  orderId: string | null;
  symbol: string;
  side: Side;
  product: Product;
  quantity: number;
  price: number;
  fees: number;
  realizedPnl: number;
  note: string | null;
  executedAt: string;
}

export interface LedgerRow {
  id: number;
  kind: "initial" | "trade" | "fees" | "realized_pnl" | "reset";
  amount: number;
  balanceAfter: number;
  ref: string | null;
  createdAt: string;
}

export interface Account {
  id: string;
  email: string;
  displayName: string;
  currency: WalletCurrency;
  locale: string;
  startingBalance: number;
  cash: number;
  resetCount: number;
  createdAt: string;
}

export interface PositionView {
  symbol: string;
  product: Product;
  quantity: number;
  avgPrice: number;
  ltp: number;
  prevClose: number;
  quoteCurrency: QuoteCurrency;
  /** Wallet-currency values. */
  invested: number;
  value: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  marginBlocked: number;
  openedAt: string;
}

export interface FundsView {
  currency: WalletCurrency;
  startingBalance: number;
  cash: number;
  marginUsed: number;
  reserved: number;
  available: number;
  holdingsValue: number;
  unrealized: number;
  equity: number;
  totalPnl: number;
  totalReturnPct: number;
  dayPnl: number;
}

export interface Portfolio {
  funds: FundsView;
  /** Margin (intraday and leveraged) positions, long or short. */
  positions: PositionView[];
  /** Delivery holdings, long only. */
  holdings: PositionView[];
  asOf: string;
}
