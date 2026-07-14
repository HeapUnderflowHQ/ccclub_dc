// Compresses a token count into a short human string (1.5K, 47.23B, 1.00T).
export function formatTokens(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

// Formats a number as USD with two decimals and thousands separators.
export function formatUSD(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MEDALS = ["🥇", "🥈", "🥉"];

// Returns a medal for the top three ranks, or a code-formatted rank number.
export function medal(rank: number): string {
  return MEDALS[rank - 1] ?? `\`#${rank}\``;
}

// Discord relative timestamp, e.g. "2 hours ago".
export function relativeTime(iso: string | undefined): string {
  if (!iso) return "unknown";
  const secs = Math.floor(new Date(iso).getTime() / 1000);
  if (!Number.isFinite(secs)) return "unknown";
  return `<t:${secs}:R>`;
}
