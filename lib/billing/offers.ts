// Retail prices are integer US cents. Allowances are internal micro-USD.
export const offers = {
  pro: { name: "NEXUS Pro", cents: 499, allowance: 2_000_000 },
  plus: { name: "NEXUS Pro Plus", cents: 999, allowance: 5_000_000 },
  extra: { name: "Ek kredi", cents: 299, allowance: 1_500_000 },
} as const;
export type Offer = keyof typeof offers;
export const offerIds = Object.keys(offers) as Offer[];
export function priceText(offer: Offer) {
  return "$" + (offers[offer].cents / 100).toFixed(2);
}
