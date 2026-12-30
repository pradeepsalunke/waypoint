import type { Issue } from './model';

// ASCII order, so plain `<` sorts ranks correctly. Never use localeCompare here.
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;

/** A key strictly between `a` and `b`. `null` means the open end on that side. */
export function rankBetween(a: string | null, b: string | null): string {
  if (a !== null && b !== null && a >= b) throw new Error(`rank order: ${a} >= ${b}`);
  return middle(a ?? '', b);
}

function middle(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + middle(a.slice(n), b.slice(n));
  }
  const low = a ? DIGITS.indexOf(a[0]) : 0;
  const high = b !== null ? DIGITS.indexOf(b[0]) : BASE;
  if (high - low > 1) return DIGITS[Math.round((low + high) / 2)];
  if (b !== null && b.length > 1) return b[0];
  return DIGITS[low] + middle(a.slice(1), null);
}

/** `count` evenly spaced keys, used for demo data. */
export function rankSeries(count: number): string[] {
  const width = 4;
  const step = Math.floor(BASE ** width / (count + 1));
  return Array.from({ length: count }, (_, i) => {
    let n = (i + 1) * step;
    let out = '';
    for (let w = 0; w < width; w++) {
      out = DIGITS[n % BASE] + out;
      n = Math.floor(n / BASE);
    }
    return out.replace(/0+$/, '');
  });
}

export const byRank = (a: Issue, b: Issue) =>
  a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id < b.id ? -1 : 1;

/**
 * Rank for dropping a card at `index` among the cards the user can see.
 * `visible` excludes the moved card. `all` is every issue in rank order, so a
 * card hidden by a filter can never end up sharing the new rank.
 */
export function rankForDrop(visible: Issue[], index: number, all: Issue[], movedId: string): string {
  const others = all.filter((i) => i.id !== movedId);
  const above = visible[index - 1];
  const below = visible[index];
  if (above) {
    const at = others.findIndex((i) => i.id === above.id);
    return rankBetween(above.rank, others[at + 1]?.rank ?? null);
  }
  if (below) {
    const at = others.findIndex((i) => i.id === below.id);
    return rankBetween(others[at - 1]?.rank ?? null, below.rank);
  }
  return rankBetween(others.at(-1)?.rank ?? null, null);
}
