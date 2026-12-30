import { Injectable, computed, inject, signal } from '@angular/core';
import { applyPatches, diff, rollBack } from './commands';
import * as db from './db';
import type { Command, Issue, Patch, SavedView } from './model';
import { byRank, rankBetween } from './rank';
import { manyIssues, seedIssues, seedViews } from './seed';
import { Toasts } from './toasts';

const HISTORY_LIMIT = 200;
const UNSAVED = 'waypoint-unsaved';
interface Sync { put: Issue[]; remove: string[]; history: Command[] }

@Injectable({ providedIn: 'root' })
export class Store {
  private toasts = inject(Toasts);
  private channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('waypoint') : null;
  private queue: Promise<unknown> = Promise.resolve();

  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly map = signal<ReadonlyMap<string, Issue>>(new Map());
  readonly history = signal<Command[]>([]);
  readonly views = signal<SavedView[]>([]);
  /** Lets anyone see the failure path without breaking their browser. */
  readonly failSaves = signal(false);

  readonly all = computed(() => [...this.map().values()].sort(byRank));
  readonly issues = computed(() => this.all().filter((i) => !i.deletedAt));

  constructor() {
    this.channel?.addEventListener('message', (e: MessageEvent<Sync | 'reload'>) => {
      if (e.data === 'reload') void this.load();
      else this.receive(e.data);
    });
  }

  /** Resolves once saved data has been read, so links to saved views can wait for it. */
  loaded: Promise<void> = Promise.resolve();
  load = () => (this.loaded = this.read());

  private async read() {
    try {
      const saved = await db.readAll();
      if (saved.seeded) {
        this.map.set(new Map(saved.issues.map((i) => [i.id, i])));
        this.history.set(saved.history);
        this.views.set(saved.views);
      } else await this.replaceAll(seedIssues(), seedViews());
      this.state.set('ready');
      this.recoverText();
    } catch {
      this.state.set('error');
    }
  }

  /**
   * A closing page can kill a database write part-way. localStorage writes finish
   * at once, so half-typed text waits there and is saved on the next visit.
   */
  keepText(id: string, text: Pick<Issue, 'title' | 'body'>) {
    localStorage.setItem(UNSAVED, JSON.stringify({ id, text }));
  }
  forgetText() { localStorage.removeItem(UNSAVED); }

  private recoverText() {
    const raw = localStorage.getItem(UNSAVED);
    if (!raw) return;
    this.forgetText();
    try {
      const { id, text } = JSON.parse(raw);
      void this.update([id], text, 'Edited text');
    } catch { /* Unreadable text is not worth stopping the app for. */ }
  }

  get = (id: string) => this.map().get(id);
  byKey = (key: number) => this.all().find((i) => i.key === key);

  update(ids: string[], change: Partial<Issue>, label: string) {
    return this.commit(label, this.patchesFor(ids, () => change));
  }

  /** Adds the label if any issue lacks it, otherwise removes it from all. */
  toggleLabel(ids: string[], labelId: string, name: string) {
    const add = ids.some((id) => !this.get(id)?.labelIds.includes(labelId));
    return this.commit(
      `${add ? 'Added' : 'Removed'} label ${name}`,
      this.patchesFor(ids, (i) => {
        const rest = i.labelIds.filter((l) => l !== labelId);
        return { labelIds: add ? [...rest, labelId] : rest };
      }),
    );
  }

  async create(fields: Pick<Issue, 'title' | 'body' | 'statusId' | 'priority' | 'assigneeId' | 'labelIds'>) {
    const now = Date.now();
    const all = this.all();
    const issue: Issue = {
      ...fields,
      id: crypto.randomUUID(),
      key: all.reduce((max, i) => Math.max(max, i.key), 0) + 1,
      rank: rankBetween(null, all[0]?.rank ?? null),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    const ok = await this.commit('Created issue', [{ id: issue.id, before: null, after: issue }], false);
    return ok ? issue : null;
  }

  async commit(label: string, patches: Patch[], toastOnError = true): Promise<boolean> {
    if (!patches.length) return true;
    const command: Command = { id: crypto.randomUUID(), label, patches, createdAt: Date.now(), undone: false };
    this.map.update((m) => applyPatches(m, patches, 'after'));
    this.history.update((h) => [...h.filter((c) => !c.undone), command].slice(-HISTORY_LIMIT));
    const ok = await this.save(patches);
    if (!ok) {
      this.map.update((m) => rollBack(m, patches));
      this.history.update((h) => h.filter((c) => c.id !== command.id));
      if (toastOnError) this.saveFailed(() => void this.commit(label, patches));
    }
    return ok;
  }

  undo() {
    const command = this.history().findLast((c) => !c.undone);
    if (command) void this.step(command, true);
    else this.toasts.show('Nothing to undo');
  }

  redo() {
    const command = this.history().find((c) => c.undone);
    if (command) void this.step(command, false);
    else this.toasts.show('Nothing to redo');
  }

  private async step(command: Command, undone: boolean) {
    const side = undone ? 'before' : 'after';
    const mark = (value: boolean) =>
      this.history.update((h) => h.map((c) => (c.id === command.id ? { ...c, undone: value } : c)));
    this.map.update((m) => applyPatches(m, command.patches, side));
    mark(undone);
    if (await this.save(command.patches)) {
      const count = command.patches.length;
      this.toasts.show(`${undone ? 'Undid' : 'Redid'}: ${command.label}${count > 1 ? ` on ${count} issues` : ''}`);
    } else {
      this.map.update((m) => rollBack(m, command.patches, side));
      mark(!undone);
      this.saveFailed(() => void this.step(command, undone));
    }
  }

  async saveView(view: SavedView) {
    const before = this.views();
    this.views.set([...before.filter((v) => v.id !== view.id), view]);
    if (await this.writeViews()) return true;
    this.views.set(before);
    this.saveFailed(() => void this.saveView(view));
    return false;
  }

  async deleteView(id: string) {
    const before = this.views();
    this.views.set(before.filter((v) => v.id !== id));
    if (await this.writeViews()) return true;
    this.views.set(before);
    this.saveFailed(() => void this.deleteView(id));
    return false;
  }

  reset = () => this.replaceAll(seedIssues(), seedViews());
  loadMany = () => this.replaceAll(manyIssues(5000), seedViews());

  private async replaceAll(issues: Issue[], views: SavedView[]) {
    await db.write({ clear: true, put: issues, history: [], views });
    this.map.set(new Map(issues.map((i) => [i.id, i])));
    this.history.set([]);
    this.views.set(views);
    this.channel?.postMessage('reload');
  }

  private patchesFor(ids: string[], change: (i: Issue) => Partial<Issue>) {
    return ids
      .map((id) => this.get(id))
      .filter((i): i is Issue => !!i)
      .map((i) => diff(i, change(i)))
      .filter((p): p is Patch => !!p);
  }

  private async writeViews() {
    try {
      if (this.failSaves()) throw new Error('Simulated failure');
      await db.write({ views: this.views() });
      this.channel?.postMessage('reload');
      return true;
    } catch {
      return false;
    }
  }

  /** Saves run one at a time, in the order the user made them. */
  private save(patches: Patch[]): Promise<boolean> {
    const put: Issue[] = [];
    const remove: string[] = [];
    for (const { id } of patches) {
      const issue = this.get(id);
      if (issue) put.push(issue);
      else remove.push(id);
    }
    const run = this.queue.then(async () => {
      try {
        if (this.failSaves()) throw new Error('Simulated failure');
        const history = this.history();
        await db.write({ put, remove, history });
        this.channel?.postMessage({ put, remove, history } satisfies Sync);
        return true;
      } catch {
        return false;
      }
    });
    this.queue = run;
    return run;
  }

  private receive({ put, remove, history }: Sync) {
    this.map.update((m) => {
      const next = new Map(m);
      put.forEach((i) => next.set(i.id, i));
      remove.forEach((id) => next.delete(id));
      return next;
    });
    this.history.set(history);
  }

  private saveFailed(retry: () => void) {
    this.toasts.show('That didn’t save, so we put it back.', { tone: 'error', action: 'Try again', run: retry });
  }
}
