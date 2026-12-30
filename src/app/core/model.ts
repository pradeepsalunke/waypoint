export type StatusId = 'backlog' | 'todo' | 'progress' | 'review' | 'done' | 'canceled';
export type Priority = 0 | 1 | 2 | 3 | 4;

export interface Issue {
  id: string;
  key: number;
  title: string;
  body: string;
  statusId: StatusId;
  priority: Priority;
  assigneeId: string | null;
  labelIds: string[];
  /** Sortable text. Moving one issue rewrites one record, never its neighbours. */
  rank: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SavedView {
  id: string;
  name: string;
  query: Record<string, string>;
}

/** `null` means the issue does not exist on that side of the change. */
export interface Patch {
  id: string;
  before: Partial<Issue> | null;
  after: Partial<Issue> | null;
}

export interface Command {
  id: string;
  label: string;
  patches: Patch[];
  createdAt: number;
  undone: boolean;
}

export const TEAM = { key: 'FER', name: 'Ferryline' };

export const STATUSES: { id: StatusId; name: string }[] = [
  { id: 'backlog', name: 'Backlog' },
  { id: 'todo', name: 'Todo' },
  { id: 'progress', name: 'In progress' },
  { id: 'review', name: 'In review' },
  { id: 'done', name: 'Done' },
  { id: 'canceled', name: 'Canceled' },
];

export const PRIORITIES: { id: Priority; name: string }[] = [
  { id: 1, name: 'Urgent' },
  { id: 2, name: 'High' },
  { id: 3, name: 'Medium' },
  { id: 4, name: 'Low' },
  { id: 0, name: 'No priority' },
];

export const PEOPLE = [
  { id: 'asha', name: 'Asha Rao', hue: 28 },
  { id: 'ben', name: 'Ben Ortiz', hue: 245 },
  { id: 'chidi', name: 'Chidi Obi', hue: 160 },
  { id: 'dana', name: 'Dana Kim', hue: 330 },
];

export const LABELS = [
  { id: 'bug', name: 'Bug', hue: 25 },
  { id: 'feature', name: 'Feature', hue: 255 },
  { id: 'design', name: 'Design', hue: 325 },
  { id: 'speed', name: 'Performance', hue: 75 },
  { id: 'docs', name: 'Docs', hue: 190 },
];

export const issueKey = (i: Pick<Issue, 'key'>) => `${TEAM.key}-${i.key}`;
export const statusName = (id: string) => STATUSES.find((s) => s.id === id)?.name ?? id;
export const priorityName = (id: number) => PRIORITIES.find((p) => p.id === id)?.name ?? '';
export const personName = (id: string | null) => PEOPLE.find((p) => p.id === id)?.name ?? 'Unassigned';
export const labelName = (id: string) => LABELS.find((l) => l.id === id)?.name ?? id;
