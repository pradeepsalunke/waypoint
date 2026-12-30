import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, type ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import type { FilterField } from '../core/filters';
import { issueKey, labelName, personName, priorityName, statusName, type Priority, type StatusId } from '../core/model';
import { Store } from '../core/store';
import { Toasts } from '../core/toasts';
import { OPTIONS, Ui } from '../core/ui';
import { Glyph } from './glyph';
import { Icon } from './icon';

interface Draft { title: string; body: string; statusId: StatusId; priority: Priority; assigneeId: string | null; labelIds: string[] }
const EMPTY: Draft = { title: '', body: '', statusId: 'todo', priority: 0, assigneeId: null, labelIds: [] };
const KEY = 'waypoint-draft';

function readDraft(): Draft {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return EMPTY; }
}

@Component({
  selector: 'wp-composer',
  imports: [CdkTrapFocus, Glyph, Icon],
  template: `
    <div class="scrim" (click)="ui.composerOpen.set(false)"></div>
    <div class="composer" role="dialog" aria-modal="true" aria-labelledby="composer-title" cdkTrapFocus>
    <form novalidate (submit)="$event.preventDefault(); submit()" (keydown)="onKey($event)">
      <header><h2 id="composer-title">New issue</h2><button type="button" class="icon-btn" aria-label="Close and keep draft" (click)="ui.composerOpen.set(false)"><wp-icon name="close" /></button></header>
      <input #title class="composer-name" type="text" aria-label="Title" placeholder="What needs doing?" maxlength="300" autocomplete="off" [value]="draft().title"
        [attr.aria-invalid]="state() === 'untitled'" [attr.aria-describedby]="message() ? 'composer-error' : null" (input)="set({ title: $any($event.target).value })" />
      @if (message(); as m) { <p id="composer-error" class="field-error" role="alert">{{ m }}</p> }
      <textarea aria-label="Description" placeholder="Add details (optional)" rows="5" [value]="draft().body" (input)="set({ body: $any($event.target).value })"></textarea>
      <div class="props">
        <button type="button" class="chip" (click)="pick('status', $event)"><wp-glyph kind="status" [value]="draft().statusId" />{{ statusName(draft().statusId) }}</button>
        <button type="button" class="chip" (click)="pick('priority', $event)"><wp-glyph kind="priority" [value]="'' + draft().priority" />{{ draft().priority ? priorityName(draft().priority) : 'Priority' }}</button>
        <button type="button" class="chip" (click)="pick('assignee', $event)"><wp-glyph kind="person" [value]="draft().assigneeId ?? 'none'" />{{ draft().assigneeId ? personName(draft().assigneeId) : 'Assignee' }}</button>
        <button type="button" class="chip" (click)="pick('label', $event)">@for (l of draft().labelIds; track l) { <wp-glyph kind="label" [value]="l" /> }{{ draft().labelIds.length === 1 ? labelName(draft().labelIds[0]) : draft().labelIds.length ? draft().labelIds.length + ' labels' : 'Labels' }}</button>
      </div>
      <footer>
        <label class="check"><input type="checkbox" [checked]="another()" (change)="another.set($any($event.target).checked)" />Create another</label>
        <button class="btn primary" type="submit" [disabled]="state() === 'saving'">{{ state() === 'saving' ? 'Saving…' : 'Create issue' }}</button>
      </footer>
    </form>
    </div>
  `,
})
export class Composer {
  protected ui = inject(Ui);
  private store = inject(Store);
  private toasts = inject(Toasts);
  private title = viewChild.required<ElementRef<HTMLInputElement>>('title');
  private cameFrom = document.activeElement as HTMLElement | null;

  protected draft = signal<Draft>({ ...readDraft(), ...(this.ui.composerStatus() ? { statusId: this.ui.composerStatus()! } : {}) });
  protected state = signal<'editing' | 'untitled' | 'saving' | 'error'>('editing');
  protected another = signal(false);
  protected message = () => this.state() === 'untitled' ? 'Give the issue a title first.' : this.state() === 'error' ? 'That didn’t save. Your text is still here, so try again.' : '';
  protected statusName = statusName; protected priorityName = priorityName; protected personName = personName; protected labelName = labelName;

  constructor() {
    effect(() => this.title().nativeElement.focus());
    effect(() => localStorage.setItem(KEY, JSON.stringify(this.draft())));
  }
  ngOnDestroy() { this.cameFrom?.focus?.(); }

  protected set(change: Partial<Draft>) {
    this.draft.update((d) => ({ ...d, ...change }));
    if (this.state() !== 'saving') this.state.set('editing');
  }

  protected pick(field: FilterField, e: Event) {
    const anchor = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const d = this.draft;
    const read: Record<FilterField, () => string[]> = {
      status: () => [d().statusId], priority: () => [String(d().priority)], assignee: () => [d().assigneeId ?? 'none'], label: () => d().labelIds,
    };
    const write: Record<FilterField, (v: string) => void> = {
      status: (v) => this.set({ statusId: v as StatusId }),
      priority: (v) => this.set({ priority: +v as Priority }),
      assignee: (v) => this.set({ assigneeId: v === 'none' ? null : v }),
      label: (v) => this.set({ labelIds: d().labelIds.includes(v) ? d().labelIds.filter((l) => l !== v) : [...d().labelIds, v] }),
    };
    this.ui.picker.set({ title: field[0].toUpperCase() + field.slice(1), options: OPTIONS[field], anchor, multi: field === 'label', selected: read[field], pick: write[field] });
  }

  protected onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void this.submit(); }
  }

  protected async submit() {
    if (this.state() === 'saving') return;
    const draft = this.draft();
    if (!draft.title.trim()) {
      this.state.set('untitled');
      this.title().nativeElement.focus();
      return;
    }
    this.state.set('saving');
    const issue = await this.store.create({ ...draft, title: draft.title.trim() });
    if (!issue) return this.state.set('error');
    this.state.set('editing');
    this.draft.update((d) => ({ ...d, title: '', body: '', labelIds: this.another() ? d.labelIds : [], ...(this.another() ? {} : EMPTY) }));
    this.toasts.show(`Created ${issueKey(issue)}`, { action: 'Open', run: () => { this.ui.composerOpen.set(false); this.ui.goTo(issue); } });
    if (this.another()) this.title().nativeElement.focus();
    else { localStorage.setItem(KEY, JSON.stringify(EMPTY)); this.ui.activeId.set(issue.id); this.ui.composerOpen.set(false); }
  }
}
