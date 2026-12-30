import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FIELDS, type FilterField, type Filters, toQuery } from './filters';
import {
  LABELS, PEOPLE, PRIORITIES, STATUSES, TEAM, issueKey, labelName, personName, priorityName, statusName,
  type Issue, type Priority, type StatusId,
} from './model';
import { Store } from './store';
import { Toasts } from './toasts';

export interface Option { id: string; name: string; glyph?: 'status' | 'priority' | 'person' | 'label' }
export interface PickerRequest {
  title: string;
  options: Option[];
  selected: () => string[];
  multi?: boolean;
  pick: (id: string) => void;
  anchor: DOMRect | null;
}
export interface Nav { move(dx: number, dy: number, extend: boolean): void; lift?(): void; drop?(): void; cancel?(): void; lifted?(): boolean }
export type Theme = 'system' | 'light' | 'dark';

export const OPTIONS: Record<FilterField, Option[]> = {
  status: STATUSES.map((s) => ({ ...s, glyph: 'status' as const })),
  priority: PRIORITIES.map((p) => ({ id: String(p.id), name: p.name, glyph: 'priority' as const })),
  assignee: [...PEOPLE.map((p) => ({ id: p.id, name: p.name, glyph: 'person' as const })), { id: 'none', name: 'Unassigned', glyph: 'person' as const }],
  label: LABELS.map((l) => ({ id: l.id, name: l.name, glyph: 'label' as const })),
};

@Injectable({ providedIn: 'root' })
export class Ui {
  private store = inject(Store);
  private router = inject(Router);
  private toasts = inject(Toasts);

  readonly picker = signal<PickerRequest | null>(null);
  readonly commandOpen = signal(false);
  readonly composerOpen = signal(false);
  readonly composerStatus = signal<StatusId | null>(null);
  readonly helpOpen = signal(false);
  readonly sidebarOpen = signal(false);
  readonly layer = computed(() =>
    this.picker() ? 'picker' : this.commandOpen() ? 'command' : this.helpOpen() ? 'help' : this.composerOpen() ? 'composer' : 'page',
  );

  readonly activeId = signal<string | null>(null);
  readonly selection = signal<ReadonlySet<string>>(new Set());
  /** Set while an issue page is open, so S, P, A and L act on that issue. */
  readonly openIssueId = signal<string | null>(null);
  readonly filters = signal<Filters | null>(null);
  readonly theme = signal<Theme>((localStorage.getItem('waypoint-theme') as Theme) ?? 'system');
  nav: Nav | null = null;
  /** The list the user came from, so Back keeps its filters. */
  lastQuery: Record<string, string> = {};

  readonly targets = computed<string[]>(() => {
    const open = this.openIssueId();
    if (open) return [open];
    const picked = [...this.selection()].filter((id) => { const i = this.store.get(id); return i && !i.deletedAt; });
    if (picked.length) return picked;
    const active = this.activeId();
    return active && this.store.get(active) ? [active] : [];
  });

  constructor() {
    effect(() => {
      const theme = this.theme();
      localStorage.setItem('waypoint-theme', theme);
      if (theme === 'system') delete document.documentElement.dataset['theme'];
      else document.documentElement.dataset['theme'] = theme;
    });
  }

  /** Closes only the top layer. Returns false when there was nothing to close. */
  closeTop(): boolean {
    if (this.picker()) this.picker.set(null);
    else if (this.commandOpen()) this.commandOpen.set(false);
    else if (this.helpOpen()) this.helpOpen.set(false);
    else if (this.composerOpen()) this.composerOpen.set(false);
    else if (this.sidebarOpen()) this.sidebarOpen.set(false);
    else if (this.nav?.lifted?.()) this.nav.cancel?.();
    else if (this.selection().size) this.selection.set(new Set());
    else return false;
    return true;
  }

  compose(statusId: StatusId | null = null) {
    this.composerStatus.set(statusId);
    this.sidebarOpen.set(false);
    this.composerOpen.set(true);
  }

  toggleSelected(id: string) {
    this.selection.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  goTo(issue: Issue) { void this.router.navigate(['/issue', issueKey(issue)]); }

  setFilters(change: Partial<Filters>) {
    const now = this.filters();
    if (!now) return;
    const saved = this.router.parseUrl(this.router.url).queryParams['saved'];
    void this.router.navigate(['/team', TEAM.key, 'issues'], {
      queryParams: { ...toQuery({ ...now, ...change }), ...(saved ? { saved } : {}) },
      replaceUrl: change.q !== undefined,
    });
  }

  clearFilters() { this.setFilters({ status: [], priority: [], assignee: [], label: [], q: '' }); }

  /** Where keyboard-opened pickers appear: next to the row they will change. */
  anchorFor(id: string | undefined): DOMRect | null {
    return (id && document.getElementById(`issue-${id}`)?.getBoundingClientRect()) || null;
  }

  editField(field: FilterField, ids = this.targets(), anchor: DOMRect | null = this.openIssueId() ? this.panelRect(field) : this.anchorFor(ids[0])) {
    if (!ids.length) return void this.toasts.show('Pick an issue first');
    const count = ids.length > 1 ? ` of ${ids.length} issues` : '';
    const issues = () => ids.map((id) => this.store.get(id)).filter((i): i is Issue => !!i);
    const common = (read: (i: Issue) => string) => {
      const values = new Set(issues().map(read));
      return values.size === 1 ? [...values] : [];
    };
    const base = { options: OPTIONS[field], anchor };
    if (field === 'status')
      this.picker.set({ ...base, title: `Set status${count}`, selected: () => common((i) => i.statusId), pick: (v) => this.change(ids, { statusId: v as StatusId }, `Status to ${statusName(v)}`) });
    if (field === 'priority')
      this.picker.set({ ...base, title: `Set priority${count}`, selected: () => common((i) => String(i.priority)), pick: (v) => this.change(ids, { priority: +v as Priority }, `Priority to ${priorityName(+v)}`) });
    if (field === 'assignee')
      this.picker.set({ ...base, title: `Assign${count ? ` ${ids.length} issues` : ''}`, selected: () => common((i) => i.assigneeId ?? 'none'), pick: (v) => this.change(ids, { assigneeId: v === 'none' ? null : v }, v === 'none' ? 'Unassigned' : `Assigned to ${personName(v)}`) });
    if (field === 'label')
      this.picker.set({ ...base, title: `Labels${count}`, multi: true, selected: () => LABELS.map((l) => l.id).filter((l) => issues().every((i) => i.labelIds.includes(l))), pick: (v) => void this.store.toggleLabel(ids, v, labelName(v)) });
  }

  change(ids: string[], change: Partial<Issue>, label: string) {
    const count = ids.length;
    void this.store.update(ids, change, label).then((ok) => {
      if (ok && count > 1) this.toasts.show(`${label} on ${count} issues`, { action: 'Undo', run: () => this.store.undo() });
    });
  }

  remove(ids = this.targets()) {
    if (!ids.length) return;
    const text = ids.length > 1 ? `Deleted ${ids.length} issues` : `Deleted ${issueKey(this.store.get(ids[0])!)}`;
    void this.store.update(ids, { deletedAt: Date.now() }, 'Deleted').then((ok) => {
      if (!ok) return;
      this.selection.set(new Set());
      this.toasts.show(text, { action: 'Undo', run: () => this.store.undo() });
    });
  }

  addFilter(anchor: DOMRect | null) {
    this.picker.set({
      title: 'Filter by', anchor, options: FIELDS, selected: () => [],
      pick: (field) => this.editFilter(field as FilterField, anchor),
    });
  }

  editFilter(field: FilterField, anchor: DOMRect | null) {
    this.picker.set({
      title: FIELDS.find((f) => f.id === field)!.name, anchor, multi: true, options: OPTIONS[field],
      selected: () => this.filters()?.[field] ?? [],
      pick: (id) => {
        const now = this.filters()?.[field] ?? [];
        this.setFilters({ [field]: now.includes(id) ? now.filter((v) => v !== id) : [...now, id] });
      },
    });
  }

  private panelRect(field: FilterField) {
    return document.querySelector(`[data-field="${field}"]`)?.getBoundingClientRect() ?? null;
  }
}
