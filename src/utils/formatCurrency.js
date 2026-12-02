export function formatCurrency(amount, currency = "USD") {
  const value = Number(amount || 0);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: String(currency || "USD").toUpperCase(),
      maximumFractionDigits: 2
    }).format(Number.isFinite(value) ? value : 0);
  } catch {
    return `${currency || "USD"} ${(Number.isFinite(value) ? value : 0).toFixed(2)}`;
  }
}

export default formatCurrency;
