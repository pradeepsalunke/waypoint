import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Actions, showKeys } from '../core/actions';
import { issueKey } from '../core/model';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Glyph } from './glyph';

interface Item { id: string; name: string; group: string; keys?: string[]; status?: string; code?: string; run: () => void }

@Component({
  selector: 'wp-command-menu',
  imports: [CdkTrapFocus, Glyph],
  template: `
    <div class="scrim" (click)="ui.commandOpen.set(false)"></div>
    <div class="command" role="dialog" aria-modal="true" aria-label="Command menu" cdkTrapFocus cdkTrapFocusAutoCapture>
      @if (about(); as a) { <p class="command-about">{{ a }}</p> }
      <input type="text" role="combobox" aria-expanded="true" aria-controls="command-list" aria-label="Search actions and issues" placeholder="Search actions and issues"
        autocomplete="off" spellcheck="false" [attr.aria-activedescendant]="items().length ? 'cmd-' + index() : null"
        [value]="query()" (input)="query.set($any($event.target).value)" (keydown)="onKey($event)" />
      <ul id="command-list" role="listbox" aria-label="Results">
        @for (item of items(); track item.id; let i = $index) {
          @if (i === 0 || items()[i - 1].group !== item.group) { <li class="group" role="presentation">{{ item.group }}</li> }
          <li role="option" [id]="'cmd-' + i" [class.on]="i === index()" [attr.aria-selected]="i === index()" (mousemove)="index.set(i)" (mousedown)="$event.preventDefault()" (click)="run(item)">
            @if (item.status) { <wp-glyph kind="status" [value]="item.status" /><span class="code">{{ item.code }}</span> }
            <span class="name">{{ item.name }}</span>
            @if (item.keys) { <span class="keys">@for (k of item.keys; track $index) { <kbd>{{ k }}</kbd> }</span> }
          </li>
        } @empty { <li class="nothing">No action or issue matches “{{ query() }}”</li> }
      </ul>
    </div>
  `,
})
export class CommandMenu {
  protected ui = inject(Ui);
  private actions = inject(Actions);
  private store = inject(Store);
  protected query = signal('');

  protected about = computed(() => {
    const ids = this.ui.targets();
    if (ids.length > 1) return `${ids.length} issues selected`;
    const issue = ids.length ? this.store.get(ids[0]) : null;
    return issue ? `${issueKey(issue)} ${issue.title}` : '';
  });

  protected items = computed<Item[]>(() => {
    const q = this.query().trim().toLowerCase();
    const found: Item[] = this.actions
      .available()
      .filter((a) => a.name.toLowerCase().includes(q))
      .map((a) => ({ id: a.id, name: a.name, group: a.group, keys: a.keys && showKeys(a.keys[0]), run: a.run }));
    if (!q) return found;
    const issues = this.store.issues().filter((i) => i.title.toLowerCase().includes(q) || issueKey(i).toLowerCase().includes(q)).slice(0, 8);
    return [...found, ...issues.map((i) => ({ id: i.id, name: i.title, group: 'Issues', status: i.statusId, code: issueKey(i), run: () => this.ui.goTo(i) }))];
  });
  protected index = linkedSignal({ source: () => this.query(), computation: () => 0 });

  protected run(item: Item) {
    this.ui.commandOpen.set(false);
    // Let focus return to the page before the action opens its own layer.
    setTimeout(() => item.run());
  }

  protected onKey(e: KeyboardEvent) {
    const count = this.items().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!count) return;
      this.index.update((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + count) % count);
      setTimeout(() => document.getElementById(`cmd-${this.index()}`)?.scrollIntoView({ block: 'nearest' }));
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const item = this.items()[this.index()];
      if (item) this.run(item);
    }
  }
}
