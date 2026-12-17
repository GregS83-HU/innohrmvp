// Format amounts the same way on the server and in the browser.
// Number.prototype.toLocaleString() with no locale uses the runtime's default
// (en-US on the server: "25,000"; the visitor's browser: e.g. "25 000"), so
// server-rendered prices didn't match the browser and React threw a
// hydration error (#418) on the pricing page. Prices are HUF, so always
// format them the Hungarian way.
const HU_NUMBER = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

export function formatHuf(amount: number): string {
  return HU_NUMBER.format(amount);
}
