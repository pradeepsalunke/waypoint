import { Component, DestroyRef, type ElementRef, computed, effect, inject, input, linkedSignal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FIELDS } from '../core/filters';
import { TEAM, labelName, personName, priorityName, statusName, type Command, type Issue } from '../core/model';
import { Store } from '../core/store';
import { ago } from '../core/time';
import { Ui } from '../core/ui';
import { Glyph } from '../ui/glyph';
import { Icon } from '../ui/icon';

@Component({
  selector: 'wp-issue',
  imports: [RouterLink, Glyph, Icon],
  host: { class: 'page', '(window:pagehide)': 'keep()' },
  template: `
    <header class="topbar">
      <button class="icon-btn only-small" aria-label="Open menu" (click)="ui.sidebarOpen.set(true)"><wp-icon name="menu" /></button>
      <nav aria-label="Breadcrumb"><a class="crumb" [routerLink]="['/team', team.key, 'issues']" [queryParams]="back"><wp-icon name="back" />All issues</a></nav>
      <h1 class="code">{{ id() }}<span class="sr"> {{ issue()?.title }}</span></h1><span class="grow"></span>
      @if (issue(); as i) { @if (!i.deletedAt) { <button class="btn danger-text" (click)="remove(i)"><wp-icon name="trash" /><span>Delete</span></button> } }
    </header>
    @if (store.state() === 'loading') {
      <div class="detail skeleton" role="status"><span class="sr">Loading issue</span><div class="detail-main"><i style="width:60%;height:24px"></i><i style="width:90%"></i><i style="width:75%"></i></div></div>
    } @else if (issue(); as i) {
      @if (i.deletedAt) {
        <div class="empty"><h2>This issue was deleted</h2><p>{{ i.title }}</p><button class="btn primary" (click)="restore(i)">Restore issue</button></div>
      } @else {
        <div class="detail">
          <div class="detail-main">
            <textarea #title class="detail-title" rows="1" aria-label="Title" maxlength="300" [value]="titleText()" [attr.aria-invalid]="!titleText().trim()" (input)="titleText.set($any($event.target).value); grow($event)" (blur)="save()" (keydown.enter)="$event.preventDefault(); $any($event.target).blur()"></textarea>
            @if (!titleText().trim()) { <p class="field-error" role="alert">An issue needs a title. Leave it empty and the old one comes back.</p> }
            <textarea #body class="detail-body" rows="6" aria-label="Description" placeholder="Add a description" [value]="bodyText()" (input)="bodyText.set($any($event.target).value); grow($event)" (blur)="save()"></textarea>
            <section class="activity" aria-labelledby="activity-title"><h2 id="activity-title">Activity</h2>
              <ol>
                @for (a of activity(); track a.id) { <li><span>{{ a.text }}</span><time [attr.datetime]="iso(a.at)">{{ ago(a.at) }}</time></li> }
                <li><span>Created</span><time [attr.datetime]="iso(i.createdAt)">{{ ago(i.createdAt) }}</time></li>
              </ol>
            </section>
          </div>
          <aside class="panel" aria-label="Properties">
            @for (f of fields; track f.id) {
              <div class="prop"><span class="prop-name">{{ f.name }}</span>
                <button class="prop-value" [attr.data-field]="f.id" [attr.aria-label]="f.name + ': ' + text(f.id, i)" (click)="ui.editField(f.id, [i.id], $any($event.currentTarget).getBoundingClientRect())">
                  @switch (f.id) {
                    @case ('status') { <wp-glyph kind="status" [value]="i.statusId" /> }
                    @case ('priority') { <wp-glyph kind="priority" [value]="'' + i.priority" /> }
                    @case ('assignee') { <wp-glyph kind="person" [value]="i.assigneeId ?? 'none'" /> }
                    @case ('label') { @for (l of i.labelIds; track l) { <wp-glyph kind="label" [value]="l" /> } }
                  }
                  <span>{{ text(f.id, i) }}</span>
                </button>
              </div>
            }
          </aside>
        </div>
      }
    } @else {
      <div class="empty"><h2>{{ id() }} doesn’t exist</h2><p>The link may be mistyped, or the demo data was reset.</p><a class="btn primary" [routerLink]="['/team', team.key, 'issues']">See all issues</a></div>
    }
  `,
})
export class IssuePage {
  readonly id = input.required<string>();
  protected ui = inject(Ui);
  protected store = inject(Store);
  protected team = TEAM; protected fields = FIELDS; protected ago = ago;
  protected back = this.ui.lastQuery;
  protected iso = (t: number) => new Date(t).toISOString();
  private titleBox = viewChild<ElementRef<HTMLTextAreaElement>>('title');
  private bodyBox = viewChild<ElementRef<HTMLTextAreaElement>>('body');

  protected issue = computed(() => {
    const [team, key] = this.id().toUpperCase().split('-');
    return team === TEAM.key ? this.store.byKey(+key) : undefined;
  });
  protected titleText = linkedSignal(() => this.issue()?.title ?? '');
  protected bodyText = linkedSignal(() => this.issue()?.body ?? '');

  protected activity = computed(() => {
    const id = this.issue()?.id;
    return this.store.history()
      .filter((c) => !c.undone)
      .flatMap((c) => c.patches.filter((p) => p.id === id && p.before).map((p) => ({ id: c.id, at: c.createdAt, text: describe(c, p.before!, p.after!) })))
      .reverse();
  });

  constructor() {
    effect(() => {
      const issue = this.issue();
      this.ui.openIssueId.set(issue && !issue.deletedAt ? issue.id : null);
      if (issue) this.ui.activeId.set(issue.id);
    });
    effect(() => {
      this.titleText(); this.bodyText();
      for (const box of [this.titleBox(), this.bodyBox()]) if (box) setTimeout(() => fit(box.nativeElement));
    });
    inject(DestroyRef).onDestroy(() => { this.save(); this.ui.openIssueId.set(null); });
  }

  /** The page is closing with the cursor still in a field. */
  protected keep() {
    const issue = this.issue();
    if (!issue || issue.deletedAt) return;
    const title = this.titleText().trim() || issue.title;
    const body = this.bodyText();
    if (title !== issue.title || body !== issue.body) this.store.keepText(issue.id, { title, body });
  }

  protected save() {
    this.store.forgetText();
    const issue = this.issue();
    if (!issue || issue.deletedAt) return;
    const title = this.titleText().trim();
    if (!title) this.titleText.set(issue.title);
    else if (title !== issue.title) void this.store.update([issue.id], { title }, 'Renamed');
    if (this.bodyText() !== issue.body) void this.store.update([issue.id], { body: this.bodyText() }, 'Edited description');
  }

  protected grow = (e: Event) => fit(e.target as HTMLTextAreaElement);
  protected remove(i: Issue) { this.ui.remove([i.id]); }
  protected restore(i: Issue) { void this.store.update([i.id], { deletedAt: null }, 'Restored'); }
  protected text(field: string, i: Issue) {
    if (field === 'status') return statusName(i.statusId);
    if (field === 'priority') return priorityName(i.priority);
    if (field === 'assignee') return personName(i.assigneeId);
    return i.labelIds.map(labelName).join(', ') || 'No labels';
  }
}

function fit(box: HTMLTextAreaElement) {
  box.style.height = 'auto';
  box.style.height = `${box.scrollHeight}px`;
}

function describe(c: Command, before: Partial<Issue>, after: Partial<Issue>): string {
  if (after.statusId && before.statusId) return `Status: ${statusName(before.statusId)} to ${statusName(after.statusId)}`;
  if (after.priority !== undefined) return `Priority: ${priorityName(before.priority!)} to ${priorityName(after.priority)}`;
  if (after.assigneeId !== undefined) return `Assignee: ${personName(before.assigneeId ?? null)} to ${personName(after.assigneeId)}`;
  return c.label;
}
