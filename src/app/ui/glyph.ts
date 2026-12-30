import { Component, computed, input } from '@angular/core';
import { LABELS, PEOPLE } from '../core/model';

const PIE: Record<string, string> = {
  progress: 'M8 8V4.5a3.5 3.5 0 0 1 0 7z',
  review: 'M8 8V4.5a3.5 3.5 0 1 1-3.5 3.5z',
};

/** Small marks for status, priority, people and labels. Always shown beside text or an accessible name. */
@Component({
  selector: 'wp-glyph',
  host: { 'aria-hidden': 'true' },
  template: `
    @switch (kind()) {
      @case ('status') {
        <svg viewBox="0 0 16 16" [attr.class]="'st st-' + value()">
          @if (value() === 'done' || value() === 'canceled') {
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path [attr.d]="value() === 'done' ? 'M5 8.2l2.1 2.1L11 6.2' : 'M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4'" class="cut" />
          } @else {
            <circle cx="8" cy="8" r="6.1" fill="none" stroke="currentColor" stroke-width="1.8" [attr.stroke-dasharray]="value() === 'backlog' ? '2.2 2.6' : null" />
            @if (pie(); as d) { <path [attr.d]="d" fill="currentColor" /> }
          }
        </svg>
      }
      @case ('priority') {
        <svg viewBox="0 0 16 16" [attr.class]="'pr pr-' + value()">
          @if (value() === '1') {
            <rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="currentColor" /><path d="M8 4.6v4M8 11.2v.1" class="cut" />
          } @else if (value() === '0') {
            <path d="M3 8h2M7 8h2M11 8h2" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          } @else {
            <rect x="2" y="9.5" width="3" height="4.5" rx="1" fill="currentColor" />
            <rect x="6.5" y="6" width="3" height="8" rx="1" fill="currentColor" [attr.opacity]="value() === '4' ? .28 : 1" />
            <rect x="11" y="2.5" width="3" height="11.5" rx="1" fill="currentColor" [attr.opacity]="value() === '2' ? 1 : .28" />
          }
        </svg>
      }
      @case ('person') {
        @if (person(); as p) { <span class="avatar" [style.--h]="p.hue" [attr.data-initials]="p.initials"></span> }
        @else { <span class="avatar none"></span> }
      }
      @case ('label') { <span class="dot" [style.--h]="hue()"></span> }
    }
  `,
})
export class Glyph {
  readonly kind = input.required<string>();
  readonly value = input.required<string>();
  protected pie = computed(() => PIE[this.value()]);
  protected hue = computed(() => LABELS.find((l) => l.id === this.value())?.hue ?? 0);
  protected person = computed(() => {
    const p = PEOPLE.find((x) => x.id === this.value());
    return p && { hue: p.hue, initials: p.name.split(' ').map((w) => w[0]).join('') };
  });
}
