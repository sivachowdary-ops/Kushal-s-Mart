// New Year offer: 20% off every product with a coupon code, for orders paid in full online.
// The banner, pop-up and coupon box switch on and off by themselves at these exact moments (India
// time), wherever the visitor's device is. The server checks the same dates before it gives the discount
// (app/api/orders/create). Don't run a Razorpay offer on the same dates: customers would get both.
export const NEW_YEAR_OFFER = {
  code: "KUSHAL20",
  percent: 20,
  startsAt: Date.parse("2026-12-31T00:00:00+05:30"),
  endsAt: Date.parse("2027-01-02T00:00:00+05:30"), // the end of 1 January
};

export function isNewYearOfferActive(now: number = Date.now()): boolean {
  return now >= NEW_YEAR_OFFER.startsAt && now < NEW_YEAR_OFFER.endsAt;
}

/** "kushal20" and " Kushal 20 " both count as KUSHAL20 */
export function normalizeCoupon(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, "").toUpperCase().slice(0, 30) : "";
}

/** The discount in paise, rounded up to the whole rupee so nobody pays in paise or gets less than 20% */
export function couponDiscount(subtotal: number): number {
  return Math.ceil((subtotal * NEW_YEAR_OFFER.percent) / 100 / 100) * 100;
}
