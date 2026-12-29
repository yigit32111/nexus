// Illustrative USD inputs, independent from any live price or billing events.
export function estimateSavings(messages, hitRatio, paidFraction = 0) {
  const lookups = messages * 30 * 0.2,
    hits = lookups * hitRatio;
  const costs = {
    db: lookups * 3 * 0.000002,
    redis: lookups * 0.000001,
    embedding: 0,
    review: 10,
    hosting: 5,
  };
  const gross = hits * paidFraction * 0.002;
  const infrastructure = Object.values(costs).reduce((a, b) => a + b, 0);
  const provider = (messages * 30 - hits) * paidFraction * 0.002;
  return {
    lookups,
    hits,
    provider,
    infrastructure,
    gross,
    net: gross - infrastructure,
    monthly: provider + infrastructure,
  };
}
for (const n of [1000, 10000, 100000, 1000000]) {
  for (const h of [10, 20, 30, 40, 50, 60]) {
    const a = estimateSavings(n, h / 100),
      b = estimateSavings(n, h / 100, 0.25);
    console.log(
      "|" +
        [
          n,
          h,
          a.hits,
          a.monthly.toFixed(2),
          a.net.toFixed(2),
          b.gross.toFixed(2),
          b.net.toFixed(2),
          b.monthly.toFixed(2),
        ].join("|") +
        "|",
    );
  }
}
