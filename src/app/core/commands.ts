import type { Issue, Patch } from './model';

type Issues = ReadonlyMap<string, Issue>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Apply one side of a change. Running `after` then `before` returns the original. */
export function applyPatches(issues: Issues, patches: Patch[], side: 'before' | 'after'): Issues {
  const next = new Map(issues);
  for (const patch of patches) {
    const value = patch[side];
    if (value === null) next.delete(patch.id);
    else next.set(patch.id, { ...next.get(patch.id), ...value } as Issue);
  }
  return next;
}

/** Undo a failed save, leaving alone any field the user has changed since. */
export function rollBack(issues: Issues, patches: Patch[], side: 'before' | 'after' = 'after'): Issues {
  const other = side === 'after' ? 'before' : 'after';
  const next = new Map(issues);
  for (const patch of patches) {
    const wrote = patch[side];
    const old = patch[other];
    const now = next.get(patch.id);
    if (old === null) next.delete(patch.id);
    else if (wrote === null || !now) next.set(patch.id, { ...now, ...old } as Issue);
    else {
      const restored: Record<string, unknown> = { ...now };
      for (const key of Object.keys(old) as (keyof Issue)[]) {
        if (same(now[key], wrote[key])) restored[key] = old[key];
      }
      next.set(patch.id, restored as unknown as Issue);
    }
  }
  return next;
}

/** Patch holding only the fields that really change, or null if none do. */
export function diff(issue: Issue, change: Partial<Issue>, now = Date.now()): Patch | null {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const key of Object.keys(change) as (keyof Issue)[]) {
    if (same(issue[key], change[key])) continue;
    before[key] = issue[key];
    after[key] = change[key];
  }
  if (!Object.keys(after).length) return null;
  return {
    id: issue.id,
    before: { ...before, updatedAt: issue.updatedAt },
    after: { ...after, updatedAt: now },
  };
}
