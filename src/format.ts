export function formatTokens(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function formatUSD(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MEDALS = ["🥇", "🥈", "🥉"];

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
