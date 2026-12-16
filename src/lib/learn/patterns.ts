import type { Candle } from "../market/types";
import type { Bias, PatternId, Trend } from "./candles";

export interface PatternDef {
  id: PatternId;
  name: string;
  bias: Bias;
  span: 1 | 2 | 3;
  /** Trend that must come before the pattern for the usual reading to apply. */
  context: Trend | "any";
  summary: string;
  anatomy: string[];
  psychology: string;
  confirm: string;
  trap: string;
  /** A drawn example: a short lead-in trend, then the pattern. */
  example: Candle[];
  /** Index of the last candle of the pattern inside `example`. */
  exampleAt: number;
}

// ------------------------------------------------------------------ example builders

type Row = [open: number, high: number, low: number, close: number];

function leadIn(dir: "down" | "up"): Row[] {
  const closes = dir === "down" ? [115, 112, 109, 106, 103, 100] : [85, 88, 91, 94, 97, 100];
  let prev = dir === "down" ? 118 : 82;
  return closes.map((close) => {
    const row: Row = [prev, Math.max(prev, close) + 1, Math.min(prev, close) - 1, close];
    prev = close;
    return row;
  });
}

function build(dir: "down" | "up", rows: Row[]): { example: Candle[]; exampleAt: number } {
  const all = [...leadIn(dir), ...rows];
  const example = all.map(([open, high, low, close], i) => ({ time: 1_700_000_000 + i * 86_400, open, high, low, close, volume: 1000 }));
  return { example, exampleAt: example.length - 1 };
}

// ------------------------------------------------------------------ the library

export const PATTERNS: PatternDef[] = [
  // ---------------------------------------------------------------- one candle
  {
    id: "bullish_marubozu",
    name: "Bullish marubozu",
    bias: "bullish",
    span: 1,
    context: "any",
    summary: "A long green candle with almost no wicks: buyers controlled the whole session.",
    anatomy: ["Close is above the open.", "The body fills at least 90% of the high-to-low range.", "The candle is long compared with recent candles."],
    psychology: "Buyers took charge at the open and never let sellers push back. Nobody sold lower, and nobody was willing to pay less than the final price.",
    confirm: "Look for the next candle to hold above the middle of the marubozu. A close back inside it means the push was exhausted.",
    trap: "After a long run-up it can be a blow-off, where late buyers pile in right before the top. Check where it appears, not only what it looks like.",
    ...build("down", [[100, 108.2, 99.8, 108]]),
  },
  {
    id: "bearish_marubozu",
    name: "Bearish marubozu",
    bias: "bearish",
    span: 1,
    context: "any",
    summary: "A long red candle with almost no wicks: sellers controlled the whole session.",
    anatomy: ["Close is below the open.", "The body fills at least 90% of the range.", "The candle is long compared with recent candles."],
    psychology: "Sellers were in control from the first trade to the last. Every bounce got sold.",
    confirm: "Watch whether the next candle stays below the marubozu's midpoint.",
    trap: "After a long fall it can mark panic selling near a bottom. A pattern that appears at the end of a move is not the same as one at the start.",
    ...build("up", [[100, 100.2, 92, 92.2]]),
  },
  {
    id: "doji",
    name: "Doji",
    bias: "neutral",
    span: 1,
    context: "any",
    summary: "Open and close are almost the same price: neither side won.",
    anatomy: ["The body is no more than 10% of the range.", "Wicks on both sides, not extreme on either.", "The candle is not tiny compared with recent ones."],
    psychology: "Buyers and sellers pushed price around during the session and ended in a draw. It shows indecision, not direction.",
    confirm: "A doji alone says nothing. Wait for the next candle to break out of its high or low and trade in that direction only if your plan says so.",
    trap: "Treating every doji as a reversal. In a quiet sideways market dojis are everywhere and mean very little.",
    ...build("down", [[100, 101.8, 95.8, 100.3]]),
  },
  {
    id: "dragonfly_doji",
    name: "Dragonfly doji",
    bias: "bullish",
    span: 1,
    context: "any",
    summary: "A doji with a long lower wick and no upper wick: sellers pushed down, buyers took it all back.",
    anatomy: ["Open, high and close are all near the same price.", "A long lower wick, at least 60% of the range.", "Almost no upper wick."],
    psychology: "Price fell sharply during the session, then buyers drove it all the way back to the open. Sellers lost their grip.",
    confirm: "It matters most near support after a fall. Wait for a green candle that closes above the dragonfly's high.",
    trap: "In the middle of a range it is just noise. Without a level or a prior fall it has no special meaning.",
    ...build("down", [[100, 100.4, 94, 100.2]]),
  },
  {
    id: "gravestone_doji",
    name: "Gravestone doji",
    bias: "bearish",
    span: 1,
    context: "any",
    summary: "A doji with a long upper wick and no lower wick: buyers pushed up, sellers took it all back.",
    anatomy: ["Open, low and close are all near the same price.", "A long upper wick, at least 60% of the range.", "Almost no lower wick."],
    psychology: "Buyers drove price up, then sellers pushed it all the way back to the open. The rally failed completely.",
    confirm: "It matters most near resistance after a rise. Wait for a red candle that closes below the gravestone's low.",
    trap: "A gravestone after a long quiet period can just be one failed spike. One candle is a clue, not a conclusion.",
    ...build("up", [[100, 106, 99.6, 99.8]]),
  },
  {
    id: "long_legged_doji",
    name: "Long-legged doji",
    bias: "neutral",
    span: 1,
    context: "any",
    summary: "A doji with long wicks on both sides: a big fight, no winner.",
    anatomy: ["Body is no more than 10% of the range.", "Both wicks are at least 30% of the range."],
    psychology: "Price swung far in both directions and returned to where it started. Uncertainty is high, often before big news or a turning point.",
    confirm: "Wait for the break of either end and let the next candle decide.",
    trap: "Reading it as bullish or bearish on its own. It only says the market is undecided.",
    ...build("down", [[100, 104, 96, 100.3]]),
  },
  {
    id: "spinning_top",
    name: "Spinning top",
    bias: "neutral",
    span: 1,
    context: "any",
    summary: "A small body with wicks on both sides: a pause, not a decision.",
    anatomy: ["Body is between 10% and 30% of the range.", "Each wick is at least a quarter of the range."],
    psychology: "Neither side could gain ground. Momentum is slowing, which can come before a reversal or just a rest.",
    confirm: "A spinning top after a strong run is a warning to tighten your plan, not a reason to trade by itself.",
    trap: "Counting every small candle as a signal. Spinning tops are very common.",
    ...build("down", [[100, 104, 96.5, 101.5]]),
  },
  {
    id: "hammer",
    name: "Hammer",
    bias: "bullish",
    span: 1,
    context: "down",
    summary: "After a fall, a small body with a long lower wick: sellers pushed down but buyers rejected the low.",
    anatomy: ["Small body near the top of the range.", "Lower wick at least twice the body.", "Little or no upper wick.", "Appears after a downtrend."],
    psychology: "Sellers drove price much lower, then buyers stepped in and pulled it back near the open. The low was rejected.",
    confirm: "Wait for the next candle to close above the hammer's high. Many hammers fail without that.",
    trap: "Buying the hammer itself with the stop far below. The long wick makes the stop wide, so your risk per share is large.",
    ...build("down", [[98.5, 100.2, 90.8, 100]]),
  },
  {
    id: "hanging_man",
    name: "Hanging man",
    bias: "bearish",
    span: 1,
    context: "up",
    summary: "The same shape as a hammer, but after a rise: a warning that sellers are testing the market.",
    anatomy: ["Small body near the top of the range.", "Lower wick at least twice the body.", "Little or no upper wick.", "Appears after an uptrend."],
    psychology: "Sellers pushed price well below the open and buyers recovered most of it, but the fact that sellers could do that at all after a rise is the warning.",
    confirm: "It needs a red candle that closes below the hanging man's body next. Without it, the uptrend may simply continue.",
    trap: "Selling short on sight. The pattern has a weak record on its own and is the least reliable of the group.",
    ...build("up", [[98.5, 100.2, 90.8, 100]]),
  },
  {
    id: "inverted_hammer",
    name: "Inverted hammer",
    bias: "bullish",
    span: 1,
    context: "down",
    summary: "After a fall, a small body with a long upper wick: buyers tried a rally, with a first sign of life.",
    anatomy: ["Small body near the bottom of the range.", "Upper wick at least twice the body.", "Little or no lower wick.", "Appears after a downtrend."],
    psychology: "Buyers pushed price up but sellers pulled it back. Sellers won the session, but buyers showed up for the first time in a while.",
    confirm: "Needs a bullish candle that opens higher or closes above the inverted hammer's high next.",
    trap: "Assuming the reversal has started. This is a weak signal until a later candle agrees with it.",
    ...build("down", [[99, 108.2, 98.8, 100.3]]),
  },
  {
    id: "shooting_star",
    name: "Shooting star",
    bias: "bearish",
    span: 1,
    context: "up",
    summary: "After a rise, a small body with a long upper wick: buyers pushed up and were rejected.",
    anatomy: ["Small body near the bottom of the range.", "Upper wick at least twice the body.", "Little or no lower wick.", "Appears after an uptrend."],
    psychology: "Buyers drove price higher, then sellers hit it back down near the open. The high was rejected.",
    confirm: "Wait for a candle that closes below the shooting star's low.",
    trap: "Shorting a strong trend because of one candle. Rejections at highs often get bought again.",
    ...build("up", [[100, 109.3, 99.8, 101.2]]),
  },

  // ---------------------------------------------------------------- two candles
  {
    id: "bullish_engulfing",
    name: "Bullish engulfing",
    bias: "bullish",
    span: 2,
    context: "down",
    summary: "After a fall, a green candle whose body fully covers the previous red body.",
    anatomy: ["First candle is red, second is green.", "The green body opens at or below the red close and closes at or above the red open.", "The green body is larger.", "Appears after a downtrend."],
    psychology: "Sellers pushed lower at the open, then buyers overpowered them and erased the whole previous move. Control passed from sellers to buyers.",
    confirm: "A strong follow-through candle, or a close above the engulfing candle's high, adds weight. A stop below the pattern's low is the usual reference.",
    trap: "Taking it in the middle of a range. Engulfing candles appear constantly, and only the ones at a meaningful level are worth attention.",
    ...build("down", [[100, 100.5, 94.5, 95], [94, 102.5, 93.5, 102]]),
  },
  {
    id: "bearish_engulfing",
    name: "Bearish engulfing",
    bias: "bearish",
    span: 2,
    context: "up",
    summary: "After a rise, a red candle whose body fully covers the previous green body.",
    anatomy: ["First candle is green, second is red.", "The red body opens at or above the green close and closes at or below the green open.", "The red body is larger.", "Appears after an uptrend."],
    psychology: "Buyers pushed higher at the open, then sellers overwhelmed them and wiped out the previous gain.",
    confirm: "A close below the engulfing candle's low, or a weak bounce, adds weight.",
    trap: "Ignoring volume and context. An engulfing candle on thin volume far from resistance is easy to fail.",
    ...build("up", [[100, 105.5, 99.5, 105], [106, 106.5, 98, 99]]),
  },
  {
    id: "bullish_harami",
    name: "Bullish harami",
    bias: "bullish",
    span: 2,
    context: "down",
    summary: "After a fall, a long red candle followed by a small candle sitting inside its body: the selling is slowing.",
    anatomy: ["A long red candle.", "A small candle, green or a doji, whose body is inside the first body.", "Appears after a downtrend."],
    psychology: "After the long sell-off, the next session opened with no follow-through. The sellers who were in a hurry are done for now.",
    confirm: "Wait for a green candle that closes above the first candle's open or at least above the second candle's high.",
    trap: "Expecting a reversal. A harami is a pause. It is weaker than an engulfing pattern.",
    ...build("down", [[101, 101.5, 93.5, 94], [95.5, 98, 95, 97]]),
  },
  {
    id: "bearish_harami",
    name: "Bearish harami",
    bias: "bearish",
    span: 2,
    context: "up",
    summary: "After a rise, a long green candle followed by a small candle inside its body: the buying is slowing.",
    anatomy: ["A long green candle.", "A small candle, red or a doji, whose body is inside the first body.", "Appears after an uptrend."],
    psychology: "After a strong rise, buyers could not extend it. Momentum has paused.",
    confirm: "Wait for a red candle that closes below the first candle's open or below the second candle's low.",
    trap: "Shorting the pause. Rising markets often take a breath and keep going.",
    ...build("up", [[99, 106.5, 98.5, 106], [104.5, 105.2, 102, 103]]),
  },
  {
    id: "piercing_line",
    name: "Piercing line",
    bias: "bullish",
    span: 2,
    context: "down",
    summary: "After a fall, a green candle opens below the previous close and recovers more than halfway up the red body.",
    anatomy: ["First candle is a long red candle.", "Second candle opens below the first close.", "It closes above the middle of the first body but below its open.", "Appears after a downtrend."],
    psychology: "Sellers started with more of the same, but buyers pushed back hard and took back over half of the previous drop.",
    confirm: "Needs the next candle to hold above the piercing candle's midpoint or low.",
    trap: "Confusing it with a bullish engulfing. Here buyers only recovered part of the drop, so the signal is weaker.",
    ...build("down", [[100, 100.4, 92, 92.5], [91, 98.4, 90.6, 98]]),
  },
  {
    id: "dark_cloud_cover",
    name: "Dark cloud cover",
    bias: "bearish",
    span: 2,
    context: "up",
    summary: "After a rise, a red candle opens above the previous close and falls more than halfway down the green body.",
    anatomy: ["First candle is a long green candle.", "Second candle opens above the first close.", "It closes below the middle of the first body but above its open.", "Appears after an uptrend."],
    psychology: "Buyers gapped up with confidence, then sellers took over and erased more than half of the prior gain.",
    confirm: "A close below the dark cloud candle's low next adds weight.",
    trap: "Taking it as a full reversal. Without a close below the first candle's open, it is still only a warning.",
    ...build("up", [[100, 107.5, 99.8, 107], [108.5, 109, 101.6, 102]]),
  },
  {
    id: "tweezer_bottom",
    name: "Tweezer bottom",
    bias: "bullish",
    span: 2,
    context: "down",
    summary: "After a fall, two candles share almost the same low: the market tried that price twice and held.",
    anatomy: ["First candle is red, second is green.", "Both lows are at nearly the same price.", "Appears after a downtrend."],
    psychology: "Sellers tried to break the same low twice and failed. That price is acting as support.",
    confirm: "A close above the high of the two candles shows buyers acting on it.",
    trap: "Treating two equal lows as proof of a bottom. Equal lows are often broken on the third try.",
    ...build("down", [[101, 101.4, 93, 94.5], [94, 99, 93.05, 98.5]]),
  },
  {
    id: "tweezer_top",
    name: "Tweezer top",
    bias: "bearish",
    span: 2,
    context: "up",
    summary: "After a rise, two candles share almost the same high: the market tried that price twice and was turned back.",
    anatomy: ["First candle is green, second is red.", "Both highs are at nearly the same price.", "Appears after an uptrend."],
    psychology: "Buyers tried to break the same high twice and failed. That price is acting as resistance.",
    confirm: "A close below the low of the two candles shows sellers acting on it.",
    trap: "Selling the second touch. Resistance that holds twice can still break on the third try.",
    ...build("up", [[100, 107, 99.5, 106.5], [106, 107.05, 101.5, 102]]),
  },
  {
    id: "inside_bar",
    name: "Inside bar",
    bias: "neutral",
    span: 2,
    context: "any",
    summary: "A candle whose whole range sits inside the previous candle's range: the market is coiling.",
    anatomy: ["The second high is not higher than the first.", "The second low is not lower than the first.", "The first (mother) candle is a significant one."],
    psychology: "Volatility shrank and neither side could push past the previous candle's extremes. Energy is building for the next move.",
    confirm: "Traders watch the mother candle's high and low. A close beyond either side shows direction. Do not guess which.",
    trap: "Guessing the breakout direction. Inside bars break both ways, and false breaks are common.",
    ...build("down", [[100, 108, 98, 106], [103, 105, 101, 104]]),
  },

  // ---------------------------------------------------------------- three candles
  {
    id: "morning_star",
    name: "Morning star",
    bias: "bullish",
    span: 3,
    context: "down",
    summary: "After a fall: a long red candle, a small pause candle, then a strong green candle that recovers over half of the red.",
    anatomy: ["A long red candle.", "A small candle that does not trade above the red close.", "A green candle closing above the middle of the red body.", "Appears after a downtrend."],
    psychology: "The fall slowed to a stall in the middle candle, and then buyers won clearly. The mood moved from selling to indecision to buying in three steps.",
    confirm: "The third candle is already the confirmation. A stop below the middle candle's low is the usual reference.",
    trap: "Seeing it everywhere. Strict morning stars are rare, and loose ones carry much less weight.",
    ...build("down", [[101, 101.5, 93, 93.5], [92, 93.5, 90.5, 92.8], [93.5, 100.5, 93.2, 100]]),
  },
  {
    id: "evening_star",
    name: "Evening star",
    bias: "bearish",
    span: 3,
    context: "up",
    summary: "After a rise: a long green candle, a small pause candle, then a strong red candle that erases over half of the green.",
    anatomy: ["A long green candle.", "A small candle that does not trade below the green close.", "A red candle closing below the middle of the green body.", "Appears after an uptrend."],
    psychology: "Buying faded to a stall and then sellers won clearly. Confidence turned into doubt, then into selling.",
    confirm: "The third candle is already the confirmation. A stop above the middle candle's high is the usual reference.",
    trap: "Selling it blindly in a strong bull market. Even good patterns fail when the trend is strong.",
    ...build("up", [[99, 107.5, 98.7, 107], [108.5, 110, 107.8, 108.8], [108, 108.4, 100, 100.5]]),
  },
  {
    id: "three_white_soldiers",
    name: "Three white soldiers",
    bias: "bullish",
    span: 3,
    context: "down",
    summary: "Three strong green candles in a row, each opening inside the last body and closing higher.",
    anatomy: ["Three green candles with solid bodies.", "Each opens within the previous body.", "Each closes higher than the one before, with short upper wicks."],
    psychology: "Buyers pressed higher steadily, session after session, with little resistance. It reads as persistent buying, not a single spike.",
    confirm: "Check how far price has already moved. If the three candles have already gone a long way, the easy part may be over.",
    trap: "Buying after the third candle with a wide stop. By then price may be stretched.",
    ...build("down", [[100, 106.3, 99.8, 106], [104, 111, 103.8, 110.5], [109, 115.5, 108.8, 115]]),
  },
  {
    id: "three_black_crows",
    name: "Three black crows",
    bias: "bearish",
    span: 3,
    context: "up",
    summary: "Three strong red candles in a row, each opening inside the last body and closing lower.",
    anatomy: ["Three red candles with solid bodies.", "Each opens within the previous body.", "Each closes lower than the one before, with short lower wicks."],
    psychology: "Sellers pushed lower steadily, session after session. The pressure is persistent.",
    confirm: "Check how far price has already dropped. A move that is already large can bounce.",
    trap: "Shorting after a big drop already happened. The best part of the move may be behind you.",
    ...build("up", [[100, 100.2, 93.8, 94], [96, 96.2, 88.8, 89], [91, 91.2, 83.8, 84]]),
  },
];

export const PATTERN_BY_ID: Record<PatternId, PatternDef> = Object.fromEntries(PATTERNS.map((p) => [p.id, p])) as Record<PatternId, PatternDef>;

export function patternSlug(id: PatternId): string {
  return id.replaceAll("_", "-");
}

export function patternFromSlug(slug: string): PatternDef | undefined {
  return PATTERN_BY_ID[slug.replaceAll("-", "_") as PatternId];
}

export const FAMILY_LABEL: Record<1 | 2 | 3, string> = { 1: "Single candle", 2: "Two candles", 3: "Three candles" };
