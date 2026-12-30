import { applyPatches, diff, rollBack } from './commands';
import { matches, parseFilters, toQuery } from './filters';
import type { Issue } from './model';
import { byRank, rankBetween, rankForDrop, rankSeries } from './rank';
import { manyIssues, seedIssues } from './seed';

const issues = () => seedIssues(1_800_000_000_000);
const asMap = (list: Issue[]) => new Map(list.map((i) => [i.id, i]));
const query = (q: Record<string, string>) => parseFilters((k) => q[k] ?? null);

describe('ranking', () => {
  it('always lands strictly between its neighbours', () => {
    // Repeatedly insert at random places, which is where naive ranks run out of room.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ranks: string[] = [];
    for (let n = 0; n < 3000; n++) {
      const at = Math.floor(random() * (ranks.length + 1));
      const rank = rankBetween(ranks[at - 1] ?? null, ranks[at] ?? null);
      ranks.splice(at, 0, rank);
    }
    expect(ranks.every((r, i) => i === 0 || ranks[i - 1] < r)).toBe(true);
  });

  it('keeps finding room when dropping into the same gap', () => {
    let top = rankBetween(null, null);
    const floor = rankBetween(null, top);
    for (let n = 0; n < 500; n++) {
      const next = rankBetween(floor, top);
      expect(next > floor && next < top).toBe(true);
      top = next;
    }
  });

  it('gives demo data unique, ordered ranks', () => {
    const ranks = rankSeries(5000);
    expect(new Set(ranks).size).toBe(5000);
    expect(ranks.every((r, i) => i === 0 || ranks[i - 1] < r)).toBe(true);
  });

  it('never collides with a card hidden by a filter', () => {
    const all = issues().sort(byRank);
    const visible = [all[2], all[9]]; // several hidden cards sit between these
    const moved = all[20];
    for (const index of [0, 1, 2]) {
      const rank = rankForDrop(visible, index, all, moved.id);
      expect(all.some((i) => i.id !== moved.id && i.rank === rank)).toBe(false);
      if (index > 0) expect(rank > visible[index - 1].rank).toBe(true);
      if (index < 2) expect(rank < visible[index].rank).toBe(true);
    }
  });
});

describe('changes', () => {
  it('undoes and redoes a bulk edit exactly', () => {
    const before = asMap(issues());
    const patches = issues().slice(0, 20).map((i) => diff(i, { statusId: 'done', priority: 1 }, 1)).filter((p) => !!p);
    const after = applyPatches(before, patches, 'after');
    expect([...after.values()].slice(0, 20).every((i) => i.statusId === 'done' && i.priority === 1)).toBe(true);
    expect(applyPatches(after, patches, 'before')).toEqual(before);
    expect(applyPatches(applyPatches(after, patches, 'before'), patches, 'after')).toEqual(after);
  });

  it('removes a created issue on undo', () => {
    const issue = issues()[0];
    const created = applyPatches(new Map(), [{ id: issue.id, before: null, after: issue }], 'after');
    expect(created.get(issue.id)).toEqual(issue);
    expect(applyPatches(created, [{ id: issue.id, before: null, after: issue }], 'before').size).toBe(0);
  });

  it('records nothing when nothing changed', () => {
    const issue = issues()[0];
    expect(diff(issue, { title: issue.title, labelIds: [...issue.labelIds] })).toBeNull();
  });

  it('keeps newer edits when an older save fails', () => {
    const issue = issues()[0];
    const first = diff(issue, { title: 'First', priority: 4 }, 1)!;
    let map = applyPatches(asMap([issue]), [first], 'after');
    map = applyPatches(map, [diff(map.get(issue.id)!, { title: 'Second' }, 2)!], 'after');
    const now = rollBack(map, [first]).get(issue.id)!;
    expect(now.title).toBe('Second');
    expect(now.priority).toBe(issue.priority);
  });
});

describe('filters', () => {
  it('survives a trip through the URL', () => {
    const f = query({ view: 'board', status: 'todo,done', label: 'bug', q: 'ferry', group: 'priority' });
    expect(parseFilters((k) => toQuery(f)[k] ?? null)).toEqual(f);
    expect(toQuery(query({}))).toEqual({});
  });

  it('ignores values it does not know', () => {
    expect(query({ view: 'spiral', group: 'mood' })).toMatchObject({ view: 'list', group: 'status' });
  });

  it('uses "or" inside a field and "and" between fields', () => {
    const f = query({ status: 'todo,review', label: 'bug' });
    const found = issues().filter((i) => matches(i, f));
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((i) => ['todo', 'review'].includes(i.statusId) && i.labelIds.includes('bug'))).toBe(true);
  });

  it('finds unassigned issues and issue numbers', () => {
    expect(issues().filter((i) => matches(i, query({ assignee: 'none' }))).every((i) => i.assigneeId === null)).toBe(true);
    expect(issues().filter((i) => matches(i, query({ q: 'fer-12' }))).map((i) => i.key)).toEqual([12]);
  });

  it('filters and sorts 5,000 issues quickly', () => {
    const many = manyIssues(5000);
    const start = performance.now();
    many.filter((i) => matches(i, query({ q: 'sailing', status: 'todo' }))).sort(byRank);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
