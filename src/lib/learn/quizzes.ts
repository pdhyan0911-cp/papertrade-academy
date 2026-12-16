import type { LevelId, QuizQuestion } from "./types";

/** Five questions per level. Each has exactly one correct option and an explanation. */
export const QUIZZES: Record<LevelId, QuizQuestion[]> = {
  0: [
    {
      q: "A trader wins when someone else loses, and every trade also pays costs. What follows for the average trader?",
      options: ["The average trader breaks even", "The average trader does worse than break-even after costs", "The average trader profits because markets rise", "It depends only on how many trades they make"],
      answer: 1,
      why: "Trading profits come from other traders, and brokers, exchanges and taxes take a cut of every round trip. So after costs the average result is below zero.",
    },
    {
      q: "You buy at the ask and sell straight away at the bid. What happens?",
      options: ["You make the spread", "You lose the spread", "Nothing, they are the same price", "You pay no costs"],
      answer: 1,
      why: "The ask is higher than the bid. Buying at the higher price and selling at the lower one loses the difference.",
    },
    {
      q: "Which is the best use of paper trading?",
      options: ["Proving you are ready for real money after one good month", "Practising mechanics and testing whether you can follow a written plan", "Taking risks you would never take with real money", "Learning how it feels to lose real money"],
      answer: 1,
      why: "Virtual money teaches platform mechanics and process. It cannot teach real fear, and one good month is a tiny sample.",
    },
    {
      q: "SEBI's studies of individual equity F&O traders in India found that in recent years roughly what share lost money?",
      options: ["About 10%", "About half", "About 9 in 10", "Almost none"],
      answer: 2,
      why: "The studies reported roughly 87% to 93% of individual F&O traders losing money across FY22 to FY26.",
    },
    {
      q: "All costs are 0.1% of the trade value per round trip. You trade ₹1,00,000 twice a day for 250 days. About how much do you pay in costs a year?",
      options: ["₹500", "₹5,000", "₹50,000", "₹5,00,000"],
      answer: 2,
      why: "500 round trips × ₹100 = ₹50,000. This is the hurdle you must beat before you make any profit.",
    },
  ],
  1: [
    {
      q: "What does the body of a candle show?",
      options: ["The highest and lowest price", "The distance from open to close", "The volume traded", "The average price"],
      answer: 1,
      why: "The body spans the open and the close. The shadows show the high and the low.",
    },
    {
      q: "A daily candle looks like a hammer at 11 a.m. What is the right way to treat it?",
      options: ["Buy at once", "Wait: the candle is not final until the period closes", "Ignore all hammers", "Sell at once"],
      answer: 1,
      why: "A candle can change shape until the period ends. Decide on closed candles unless your plan says otherwise.",
    },
    {
      q: "Which describes an uptrend?",
      options: ["Higher highs and higher lows", "Price staying between two levels", "Lower highs and lower lows", "Rising volume only"],
      answer: 0,
      why: "An uptrend is a series of higher highs and higher lows. A break below the last swing low is the first warning.",
    },
    {
      q: "Why do support and resistance zones sometimes hold?",
      options: ["They are guaranteed by exchange rules", "Many traders have orders near the same obvious prices, and people remember earlier prices", "Price cannot cross a round number", "Indicators prevent it"],
      answer: 1,
      why: "Orders cluster around obvious levels and traders remember prior prices. It is a tendency, not a rule.",
    },
    {
      q: "A stop-loss order is triggered during a large overnight gap. What can happen?",
      options: ["It always fills exactly at the trigger", "It can fill well beyond the trigger price", "It is cancelled and you lose nothing", "It fills at the previous close"],
      answer: 1,
      why: "A stop becomes an exit order once triggered, and in a gap the next available price can be far from your trigger.",
    },
  ],
  2: [
    {
      q: "A hammer and a hanging man have the same shape. What separates them?",
      options: ["The colour of the body", "The trend that came before", "The volume", "The timeframe"],
      answer: 1,
      why: "A hammer follows a fall and a hanging man follows a rise. Context decides the name and the reading.",
    },
    {
      q: "What does a bullish engulfing pattern need?",
      options: ["A small green candle inside a red one", "A green body that fully covers the previous red body, after a fall", "Two dojis in a row", "Three green candles"],
      answer: 1,
      why: "The second, green body must be larger and cover the first red body, and it matters most after a downtrend.",
    },
    {
      q: "A doji by itself tells you:",
      options: ["The trend will reverse", "The market was undecided in that period", "Prices will rise", "Volume is low"],
      answer: 1,
      why: "A doji means open and close were nearly equal. It shows indecision and says nothing about direction.",
    },
    {
      q: "Which statement best matches the research on candlestick patterns?",
      options: ["They reliably predict reversals in all markets", "Evidence is mixed and generally weak, and weaker after costs", "They have been proven useless in every study", "They only work on weekly charts"],
      answer: 1,
      why: "Some studies found limited predictive power in some periods, while many others found little or none, especially after costs.",
    },
    {
      q: "Which question should you answer before taking a pattern trade?",
      options: ["How many followers does the person who posted it have?", "Where is my stop, and what is the reward-to-risk?", "Is the candle my favourite colour?", "Did it appear on the one-minute chart?"],
      answer: 1,
      why: "If you cannot name your stop and the reward-to-risk before entering, you do not have a trade.",
    },
  ],
  3: [
    {
      q: "Why do moving averages lag?",
      options: ["They are calculated from past prices", "They use only volume", "They are updated daily by the exchange", "They ignore recent prices"],
      answer: 0,
      why: "A moving average is built from earlier closes, so it can confirm a trend only after it started.",
    },
    {
      q: "RSI is at 78 in a strong uptrend. The best reading is:",
      options: ["Sell at once, it is overbought", "RSI can stay high for a long time in strong trends, so use it as a momentum clue", "RSI is broken", "Buy more with no stop"],
      answer: 1,
      why: "'Overbought' is a label, not a sell signal. Strong uptrends can keep RSI above 70 for weeks.",
    },
    {
      q: "Which pair measures the same thing and adds little when used together?",
      options: ["RSI and Stochastic", "A moving average and RSI", "Volume and a trend line", "ATR and a moving average"],
      answer: 0,
      why: "RSI and Stochastic are both momentum oscillators built from recent price changes. They tend to agree because they repeat the same information.",
    },
    {
      q: "A setup works only if RSI is exactly 13, not 14. What does this suggest?",
      options: ["You found a precise secret", "The result is probably overfitted or lucky", "Use 13 everywhere", "Nothing"],
      answer: 1,
      why: "A real edge should survive small changes to the settings. If it does not, you probably fitted the past.",
    },
    {
      q: "The daily chart is in a downtrend and the hourly chart shows a buy signal. The cleanest approach is:",
      options: ["Treat the trade as against the larger trend: skip it or use a small size", "Always buy", "Ignore the daily chart", "Double the size"],
      answer: 0,
      why: "Higher timeframes give direction. A trade against it is working against the larger move.",
    },
  ],
  4: [
    {
      q: "Account ₹5,00,000, risk 1%, buy at ₹250 with a stop at ₹240. About how many shares?",
      options: ["200", "500", "2,000", "5,000"],
      answer: 1,
      why: "Risk is ₹5,000. Distance is ₹10 a share. ₹5,000 ÷ ₹10 = 500 shares.",
    },
    {
      q: "A strategy wins 60% of the time, makes 0.5R on winners and loses 1R on losers. Its expectancy is:",
      options: ["+0.3R", "+0.1R", "-0.1R", "+0.6R"],
      answer: 2,
      why: "0.6 × 0.5 − 0.4 × 1 = 0.3 − 0.4 = −0.1R per trade. A high win rate does not make it profitable.",
    },
    {
      q: "Your account falls 50%. What gain do you need to get back to where you started?",
      options: ["+50%", "+75%", "+100%", "+200%"],
      answer: 2,
      why: "From 50 you need to double to reach 100, which is +100%.",
    },
    {
      q: "Which of these is allowed with a stop-loss?",
      options: ["Moving it further away to avoid a loss", "Moving it closer to protect profit", "Removing it when price gets close", "Doubling the position instead"],
      answer: 1,
      why: "You may tighten a stop to protect profit. Loosening it turns a planned loss into an unplanned one.",
    },
    {
      q: "What is the main purpose of a trading journal?",
      options: ["To show off results", "To give an honest record so you can learn from data instead of memory", "To replace a trading plan", "To calculate tax"],
      answer: 1,
      why: "Memory is selective. Recording each trade and whether you followed the plan lets you find and fix real mistakes.",
    },
  ],
  5: [
    {
      q: "You buy a call option and the share price rises, but slowly, and the option expires lower in value. Why can this happen?",
      options: ["Options never gain value", "Time decay can outweigh a slow price move", "The exchange made a mistake", "Calls only profit when price falls"],
      answer: 1,
      why: "An option's time value shrinks every day. If price moves too slowly, decay can outweigh the gain.",
    },
    {
      q: "Why do many obvious breakouts fail at first?",
      options: ["Stop orders cluster beyond obvious levels and the burst can reverse", "Exchanges close early", "Charts are inaccurate", "They never fail"],
      answer: 0,
      why: "Orders cluster just beyond obvious levels. Price can push through, trigger them, and then reverse.",
    },
    {
      q: "Which is a backtesting error called lookahead bias?",
      options: ["Testing too many instruments", "Using information that was not available at the time of the trade", "Using a long history", "Including costs"],
      answer: 1,
      why: "Lookahead bias means the test uses future information, for example a candle's close for an entry at its open.",
    },
    {
      q: "Over 100 trades at a 50% win rate, what is a normal longest losing streak?",
      options: ["About 2", "About 3", "About 6 or 7", "Never more than 4"],
      answer: 2,
      why: "Streaks are longer than people expect. Position sizing must survive them.",
    },
    {
      q: "Which is a red flag when learning from a social media trader?",
      options: ["They show full verifiable account statements including losses", "Their main income comes from selling courses and signals, and they show only winning screenshots", "They talk about risk limits", "They publish a written plan"],
      answer: 1,
      why: "If the business is selling hope and only wins are shown, you are looking at marketing. Look for independent verification and honest loss reporting.",
    },
  ],
};
