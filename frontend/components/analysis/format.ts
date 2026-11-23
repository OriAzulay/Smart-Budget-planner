// Bidi isolates keep the minus sign and the shekel sign in place inside RTL text.
const isolate = (s: string) => `⁦${s}⁩`

export function formatMoney(n: number) {
  return isolate(`₪${Math.round(n).toLocaleString("en-US")}`.replace("₪-", "-₪"))
}

export function formatPercent(ratio: number | null, signed = false) {
  if (ratio === null) return "—"
  const pct = Math.round(ratio * 100)
  return isolate(`${signed && pct > 0 ? "+" : ""}${pct}%`)
}
