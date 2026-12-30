import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { Ui } from '../core/ui';
import { Glyph } from './glyph';
import { Icon } from './icon';

/** The single picker behind status, priority, assignee, labels and filters. */
@Component({
  selector: 'wp-picker',
  imports: [CdkTrapFocus, Glyph, Icon],
  template: `
    @if (ui.picker(); as p) {
      <div class="scrim clear" (click)="ui.picker.set(null)"></div>
      <div class="picker" role="dialog" [attr.aria-label]="p.title" [style.left.px]="pos().left" [style.top.px]="pos().top" cdkTrapFocus cdkTrapFocusAutoCapture>
        <input class="picker-input" type="text" role="combobox" aria-expanded="true" aria-controls="picker-list" aria-autocomplete="list"
          autocomplete="off" spellcheck="false" [placeholder]="p.title" [attr.aria-label]="p.title" [attr.aria-activedescendant]="shown().length ? 'opt-' + index() : null"
          [value]="query()" (input)="query.set($any($event.target).value)" (keydown)="onKey($event)" />
        <ul id="picker-list" role="listbox" [attr.aria-label]="p.title" [attr.aria-multiselectable]="p.multi || null">
          @for (o of shown(); track o.id; let i = $index) {
            <li role="option" [id]="'opt-' + i" [class.on]="i === index()" [attr.aria-selected]="p.selected().includes(o.id)"
              (mousemove)="index.set(i)" (mousedown)="$event.preventDefault()" (click)="choose(o.id)">
              @if (o.glyph) { <wp-glyph [kind]="o.glyph" [value]="o.id" /> }
              <span>{{ o.name }}</span>
              @if (p.selected().includes(o.id)) { <wp-icon name="check" /> }
            </li>
          } @empty { <li class="nothing">Nothing matches “{{ query() }}”</li> }
        </ul>
        @if (p.multi) { <button class="btn primary picker-done" (click)="ui.picker.set(null)">Done</button> }
      </div>
    }
  `,
})
export class Picker {
  protected ui = inject(Ui);
  protected query = linkedSignal({ source: () => this.ui.picker(), computation: () => '' });
  protected shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return (this.ui.picker()?.options ?? []).filter((o) => o.name.toLowerCase().includes(q));
  });
  protected index = linkedSignal({
    source: () => ({ p: this.ui.picker(), q: this.query() }),
    computation: ({ p, q }) => (q || !p || p.multi ? 0 : Math.max(0, p.options.findIndex((o) => p.selected().includes(o.id)))),
  });
  protected pos = computed(() => {
    const p = this.ui.picker();
    const width = 248;
    const height = 58 + (p?.options.length ?? 0) * 36 + (p?.multi ? 52 : 0);
    const a = p?.anchor;
    if (!a) return { left: Math.max(8, (innerWidth - width) / 2), top: innerHeight * 0.2 };
    // A whole row is wide, so sit near its start rather than under its middle.
    const left = Math.min(Math.max(8, a.left + (a.width > 400 ? 40 : 0)), innerWidth - width - 8);
    const below = a.bottom + 6;
    return { left, top: below + height > innerHeight ? Math.max(8, a.top - height - 6) : below };
  });

  protected choose(id: string) {
    const p = this.ui.picker()!;
    if (!p.multi) this.ui.picker.set(null);
    p.pick(id);
  }

  protected onKey(e: KeyboardEvent) {
    const count = this.shown().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (count) this.index.update((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const option = this.shown()[this.index()];
      if (option) this.choose(option.id);
    }
  }
}
