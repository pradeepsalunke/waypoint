import { Component, computed, input } from '@angular/core';

const PATHS: Record<string, string> = {
  plus: 'M8 3v10M3 8h10',
  search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.8 10.8L14 14',
  filter: 'M2 4h12M4.5 8h7M6.5 12h3',
  close: 'M4 4l8 8M12 4l-8 8',
  menu: 'M2 4.5h12M2 8h12M2 11.5h12',
  list: 'M5.5 4H14M5.5 8H14M5.5 12H14M2 4h.5M2 8h.5M2 12h.5',
  board: 'M2.5 2.5h3v11h-3zM6.8 2.5h3v7h-3zM11 2.5h3v9h-3z',
  issues: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 8.5v-.5',
  view: 'M2 5l6-3 6 3-6 3zM2 8l6 3 6-3M2 11l6 3 6-3',
  settings: 'M2 5h6M12 5h2M2 11h2M8 11h6M10 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  check: 'M3 8.5l3.2 3.2L13 4.8',
  trash: 'M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.7 9h6.6l.7-9',
  back: 'M10 3L5 8l5 5',
  undo: 'M5.5 3L2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H6',
};

@Component({
  selector: 'wp-icon',
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="d()" /></svg>`,
})
export class Icon {
  readonly name = input.required<string>();
  protected d = computed(() => PATHS[this.name()]);
}
