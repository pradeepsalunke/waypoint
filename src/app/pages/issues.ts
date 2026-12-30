import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FIELDS, isFiltered, matches, parseFilters, toQuery, type FilterField, type GroupBy } from '../core/filters';
import { STATUSES, TEAM, issueKey, labelName, personName, priorityName, statusName, type Issue, type StatusId } from '../core/model';
import { rankForDrop } from '../core/rank';
import { Store } from '../core/store';
import { Toasts } from '../core/toasts';
import { OPTIONS, Ui, type Nav, type Option } from '../core/ui';
import { shortDate } from '../core/time';
import { Glyph } from '../ui/glyph';
import { Icon } from '../ui/icon';

type Row = { kind: 'group'; id: string; option: Option; count: number } | { kind: 'issue'; id: string; issue: Issue };
interface Lift { id: string; from: StatusId; statusId: StatusId; index: number }
const COLUMN_LIMIT = 60;

@Component({
  selector: 'wp-issues',
  imports: [ScrollingModule, CdkDropListGroup, CdkDropList, CdkDrag, Glyph, Icon],
  templateUrl: './issues.html',
  host: { class: 'page issues-page' },
})
export class Issues implements Nav {
  protected ui = inject(Ui);
  protected store = inject(Store);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toasts = inject(Toasts);
  private live = inject(LiveAnnouncer);
  private viewport = viewChild(CdkVirtualScrollViewport);

  private params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected filters = computed(() => parseFilters((k) => this.params().get(k)));
  protected filtered = computed(() => isFiltered(this.filters()));
  protected savedView = computed(() => this.store.views().find((v) => v.id === this.params().get('saved')));
  protected heading = computed(() => this.savedView()?.name ?? 'All issues');
  protected changedView = computed(() => {
    const v = this.savedView();
    return !v || JSON.stringify(toQuery(parseFilters((k) => v.query[k] ?? null))) !== JSON.stringify(toQuery(this.filters()));
  });
  protected canSave = computed(() => this.changedView() && Object.keys(toQuery(this.filters())).length > 0);

  protected visible = computed(() => this.store.issues().filter((i) => matches(i, this.filters())));
  protected collapsed = signal<ReadonlySet<string>>(new Set());
  protected rows = computed<Row[]>(() => {
    const { group } = this.filters();
    const issues = this.visible();
    const asRow = (issue: Issue): Row => ({ kind: 'issue', id: issue.id, issue });
    if (group === 'none') return issues.map(asRow);
    const read: Record<Exclude<GroupBy, 'none'>, (i: Issue) => string> = {
      status: (i) => i.statusId, priority: (i) => String(i.priority), assignee: (i) => i.assigneeId ?? 'none',
    };
    const buckets = Map.groupBy(issues, read[group]);
    return OPTIONS[group].flatMap((option) => {
      const found = buckets.get(option.id) ?? [];
      if (!found.length) return [];
      const head: Row = { kind: 'group', id: `group-${option.id}`, option, count: found.length };
      return this.collapsed().has(option.id) ? [head] : [head, ...found.map(asRow)];
    });
  });

  protected carried = signal<Lift | null>(null);
  protected dragging = signal(false);
  protected limits = signal<Record<string, number>>({});
  protected columns = computed(() => {
    const lift = this.carried();
    const moving = lift && this.store.get(lift.id);
    const buckets = Map.groupBy(this.visible().filter((i) => i.id !== lift?.id), (i) => i.statusId);
    return STATUSES.map((s) => {
      const issues = [...(buckets.get(s.id) ?? [])];
      if (lift && moving && lift.statusId === s.id) issues.splice(lift.index, 0, moving);
      const limit = this.limits()[s.id] ?? COLUMN_LIMIT;
      return { ...s, total: issues.length, issues: issues.slice(0, limit) };
    });
  });

  protected chips = computed(() =>
    FIELDS.filter(({ id }) => this.filters()[id].length).map((f) => {
      const names = this.filters()[f.id].map((v) => OPTIONS[f.id].find((o) => o.id === v)?.name ?? v);
      return { ...f, text: names.length > 2 ? `${names.length} selected` : names.join(' or ') };
    }),
  );
  protected skeleton = Array.from({ length: 12 }, (_, i) => 34 + ((i * 17) % 42));
  protected fields = FIELDS;
  protected issueKey = issueKey; protected statusName = statusName; protected labelName = labelName;
  protected personName = personName; protected priorityName = priorityName; protected shortDate = shortDate;
  protected rowId = (_: number, row: Row) => row.id;
  protected naming = signal(false);

  constructor() {
    this.ui.nav = this;
    effect(() => { this.ui.filters.set(this.filters()); this.ui.lastQuery = toQuery(this.filters()); });
    // Keep a valid active issue when filters, deletes or undo change the list.
    effect(() => {
      const order = this.order();
      const active = untracked(this.ui.activeId);
      if (this.store.state() === 'ready' && (!active || !order.includes(active))) this.ui.activeId.set(order[0] ?? null);
    });
    effect(() => {
      this.filters();
      untracked(() => this.carried.set(null));
    });
    // Coming back from an issue: put the active row on screen again.
    setTimeout(() => this.reveal());
  }

  ngOnDestroy() {
    if (this.ui.nav === this) this.ui.nav = null;
    this.ui.filters.set(null);
    this.ui.selection.set(new Set());
  }

  private order = computed(() =>
    this.filters().view === 'board'
      ? this.columns().flatMap((c) => c.issues.map((i) => i.id))
      : this.rows().filter((r) => r.kind === 'issue').map((r) => r.id),
  );

  // ---- Keyboard movement -------------------------------------------------
  move(dx: number, dy: number, extend: boolean) {
    if (this.carried()) return this.moveLifted(dx, dy);
    const active = this.ui.activeId();
    let next: string | undefined;
    if (this.filters().view === 'board') {
      const cols = this.columns();
      let c = cols.findIndex((col) => col.issues.some((i) => i.id === active));
      if (c < 0) next = this.order()[0];
      else {
        const r = cols[c].issues.findIndex((i) => i.id === active);
        if (dx) {
          do c += dx; while (cols[c] && !cols[c].issues.length);
          next = cols[c]?.issues[Math.min(r, cols[c].issues.length - 1)]?.id;
        } else next = cols[c].issues[r + dy]?.id;
      }
    } else if (dy) {
      const order = this.order();
      next = active ? order[order.indexOf(active) + dy] : order[0];
    }
    if (!next) return;
    if (extend) this.ui.selection.update((s) => new Set([...s, ...(active ? [active] : []), next]));
    this.ui.activeId.set(next);
    this.reveal();
  }

  private reveal() {
    const id = this.ui.activeId();
    const view = this.viewport();
    if (view) {
      const at = this.rows().findIndex((r) => r.id === id);
      const top = at * 44;
      const from = view.measureScrollOffset();
      const size = view.getViewportSize();
      if (at < 0 || !size) return;
      if (top < from + 44) view.scrollToOffset(Math.max(0, top - 44));
      else if (top + 44 > from + size) view.scrollToOffset(top + 88 - size);
    } else setTimeout(() => document.getElementById(`issue-${id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }

  // ---- Moving a card without a mouse -------------------------------------
  lifted = () => !!this.carried();

  lift() {
    if (this.filters().view !== 'board') return;
    const id = this.ui.activeId();
    const col = this.columns().find((c) => c.issues.some((i) => i.id === id));
    if (!id || !col) return;
    this.carried.set({ id, from: col.id, statusId: col.id, index: col.issues.findIndex((i) => i.id === id) });
    this.say(`Picked up ${issueKey(this.store.get(id)!)}. Use the arrow keys to move it, Space to drop, Escape to cancel.`);
  }

  private moveLifted(dx: number, dy: number) {
    const lift = this.carried()!;
    const at = STATUSES.findIndex((s) => s.id === lift.statusId);
    const statusId = STATUSES[Math.min(STATUSES.length - 1, Math.max(0, at + dx))].id;
    const others = this.columns().find((c) => c.id === statusId)!.issues.filter((i) => i.id !== lift.id).length;
    const index = Math.min(others, Math.max(0, lift.index + dy));
    this.carried.set({ ...lift, statusId, index });
    this.say(`${statusName(statusId)}, position ${index + 1} of ${others + 1}`);
    this.reveal();
  }

  drop() {
    const lift = this.carried();
    if (!lift) return;
    this.carried.set(null);
    this.place(lift.id, lift.statusId, lift.index);
  }

  cancel() {
    this.carried.set(null);
    this.say('Move cancelled');
  }

  // ---- Moving a card with a mouse or finger ------------------------------
  protected dropped(e: CdkDragDrop<StatusId, StatusId, string>) {
    if (e.previousContainer === e.container && e.previousIndex === e.currentIndex) return;
    this.place(e.item.data, e.container.data, e.currentIndex);
  }

  /** Status and position change together, so one undo reverses the whole move. */
  private place(id: string, statusId: StatusId, index: number) {
    const issue = this.store.get(id)!;
    const column = this.visible().filter((i) => i.statusId === statusId && i.id !== id);
    if (issue.statusId === statusId && this.visible().filter((i) => i.statusId === statusId).findIndex((i) => i.id === id) === index) return;
    const rank = rankForDrop(column, index, this.store.all(), id);
    const moved = issue.statusId !== statusId;
    void this.store.update([id], { statusId, rank }, moved ? `Moved to ${statusName(statusId)}` : 'Reordered').then((ok) => {
      if (!ok) return;
      const now = this.store.get(id);
      const text = `${issueKey(issue)} moved to ${statusName(statusId)}`;
      if (now && !matches(now, this.filters())) {
        this.toasts.show(`${text}, which this filter hides`, { action: 'Undo', run: () => this.store.undo() });
      } else this.say(text);
    });
  }

  private say(text: string) { void this.live.announce(text, 'assertive'); }

  // ---- Mouse -------------------------------------------------------------
  protected open(issue: Issue, e: Event) {
    if (this.dragging()) return;
    this.ui.activeId.set(issue.id);
    if ((e as MouseEvent).metaKey || (e as MouseEvent).ctrlKey) this.ui.toggleSelected(issue.id);
    else this.ui.goTo(issue);
  }

  protected select(issue: Issue, e: MouseEvent) {
    e.stopPropagation();
    const from = this.ui.activeId();
    this.ui.activeId.set(issue.id);
    if (!e.shiftKey || !from) return this.ui.toggleSelected(issue.id);
    const order = this.order();
    const [a, b] = [order.indexOf(from), order.indexOf(issue.id)].sort((x, y) => x - y);
    this.ui.selection.update((s) => new Set([...s, ...order.slice(a, b + 1)]));
  }

  protected edit(field: FilterField, issue: Issue, e: Event) {
    e.stopPropagation();
    this.ui.activeId.set(issue.id);
    this.ui.editField(field, [issue.id], (e.currentTarget as HTMLElement).getBoundingClientRect());
  }

  protected rect = (e: Event) => (e.currentTarget as HTMLElement).getBoundingClientRect();
  protected dragStarted() { this.dragging.set(true); }
  // The browser fires a click right after a drop. Ignore that one.
  protected dragEnded() { setTimeout(() => this.dragging.set(false), 50); }

  protected removeFilter(field: FilterField) { this.ui.setFilters({ [field]: [] }); }

  protected toggleGroup(id: string) {
    this.collapsed.update((c) => { const next = new Set(c); if (!next.delete(id)) next.add(id); return next; });
  }
  protected showMore(id: string) { this.limits.update((l) => ({ ...l, [id]: (l[id] ?? COLUMN_LIMIT) + COLUMN_LIMIT })); }

  protected chooseGroup(e: Event) {
    this.ui.picker.set({
      title: 'Group by', anchor: this.rect(e), selected: () => [this.filters().group],
      options: [{ id: 'status', name: 'Status' }, { id: 'priority', name: 'Priority' }, { id: 'assignee', name: 'Assignee' }, { id: 'none', name: 'No grouping' }],
      pick: (group) => this.ui.setFilters({ group: group as GroupBy }),
    });
  }

  protected async saveView(name: string) {
    if (!name.trim()) return;
    const view = { id: crypto.randomUUID(), name: name.trim(), query: toQuery(this.filters()) };
    this.naming.set(false);
    if (!(await this.store.saveView(view))) return;
    this.toasts.show(`Saved “${view.name}”`);
    void this.router.navigate(['/views', view.id]);
  }

  protected async deleteView(id: string) {
    if (!(await this.store.deleteView(id))) return;
    this.toasts.show('View deleted. Its issues are still here.');
    void this.router.navigate(['/team', TEAM.key, 'issues']);
  }
}
