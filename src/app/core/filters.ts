import type { Issue } from './model';
import { issueKey } from './model';

export type FilterField = 'status' | 'priority' | 'assignee' | 'label';
export type GroupBy = 'status' | 'priority' | 'assignee' | 'none';

export interface Filters {
  status: string[];
  priority: string[];
  assignee: string[];
  label: string[];
  q: string;
  group: GroupBy;
  view: 'list' | 'board';
}

export const FIELDS: { id: FilterField; name: string }[] = [
  { id: 'status', name: 'Status' },
  { id: 'priority', name: 'Priority' },
  { id: 'assignee', name: 'Assignee' },
  { id: 'label', name: 'Label' },
];
const GROUPS: GroupBy[] = ['status', 'priority', 'assignee', 'none'];

export function parseFilters(get: (key: string) => string | null): Filters {
  const list = (key: string) => (get(key) ?? '').split(',').filter(Boolean);
  const group = get('group') as GroupBy;
  return {
    status: list('status'),
    priority: list('priority'),
    assignee: list('assignee'),
    label: list('label'),
    q: get('q') ?? '',
    group: GROUPS.includes(group) ? group : 'status',
    view: get('view') === 'board' ? 'board' : 'list',
  };
}

/** Defaults are left out so shared links stay short. */
export function toQuery(f: Filters): Record<string, string> {
  const out: Record<string, string> = {};
  if (f.view !== 'list') out['view'] = f.view;
  if (f.group !== 'status') out['group'] = f.group;
  for (const { id } of FIELDS) if (f[id].length) out[id] = f[id].join(',');
  if (f.q) out['q'] = f.q;
  return out;
}

export const isFiltered = (f: Filters) => !!f.q.trim() || FIELDS.some(({ id }) => f[id].length > 0);

/** Values inside one field are "or". Different fields are "and". */
export function matches(issue: Issue, f: Filters): boolean {
  if (f.status.length && !f.status.includes(issue.statusId)) return false;
  if (f.priority.length && !f.priority.includes(String(issue.priority))) return false;
  if (f.assignee.length && !f.assignee.includes(issue.assigneeId ?? 'none')) return false;
  if (f.label.length && !f.label.some((l) => issue.labelIds.includes(l))) return false;
  const q = f.q.trim().toLowerCase();
  return !q || issue.title.toLowerCase().includes(q) || issueKey(issue).toLowerCase().includes(q);
}
