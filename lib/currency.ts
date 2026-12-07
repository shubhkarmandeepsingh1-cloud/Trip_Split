export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  rateFromUSD: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: "INR", symbol: "₹", name: "Indian Rupee", rateFromUSD: 84.5 },
  { code: "USD", symbol: "$", name: "US Dollar", rateFromUSD: 1.0 },
  { code: "EUR", symbol: "€", name: "Euro", rateFromUSD: 0.92 },
  { code: "GBP", symbol: "£", name: "British Pound", rateFromUSD: 0.79 },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", rateFromUSD: 152.0 },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham", rateFromUSD: 3.67 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", rateFromUSD: 1.34 },
  { code: "THB", symbol: "฿", name: "Thai Baht", rateFromUSD: 34.8 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", rateFromUSD: 1.54 },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", rateFromUSD: 1.39 },
];

export function getCurrencyMeta(code: string): CurrencyMeta {
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === code.toUpperCase()) ?? {
      code: code.toUpperCase(),
      symbol: code.toUpperCase() + " ",
      name: code.toUpperCase(),
      rateFromUSD: 1,
    }
  );
}

export function formatCurrency(amount: number, currency = "INR"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: Math.abs(safe % 1) < 0.005 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    const meta = getCurrencyMeta(currency);
    return `${meta.symbol}${safe.toFixed(2)}`;
  }
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): number {
  if (!Number.isFinite(amount)) return 0;
  const from = getCurrencyMeta(fromCurrency);
  const to = getCurrencyMeta(toCurrency);
  if (from.code === to.code) return Math.round(amount * 100) / 100;
  const usdValue = amount / from.rateFromUSD;
  return Math.round(usdValue * to.rateFromUSD * 100) / 100;
}
