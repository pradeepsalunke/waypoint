import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TEAM } from './model';
import { Store } from './store';
import { Ui } from './ui';

export interface Action {
  id: string;
  name: string;
  keys?: string[];
  group: 'Issue' | 'Create' | 'Go to' | 'View' | 'Edit';
  /** Hidden from the command menu, for example plain arrow keys. */
  quiet?: boolean;
  when?: () => boolean;
  run: () => void;
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const NAMES: Record<string, string> = {
  mod: isMac ? '⌘' : 'Ctrl', shift: isMac ? '⇧' : 'Shift', arrowdown: '↓', arrowup: '↑', arrowleft: '←', arrowright: '→',
  enter: 'Enter', escape: 'Esc', space: 'Space', backspace: isMac ? '⌫' : 'Backspace',
};
export const showKeys = (combo: string) => combo.split('+').map((k) => NAMES[k] ?? k.toUpperCase());

/** One list of actions. Both the keyboard and the command menu read from it. */
@Injectable({ providedIn: 'root' })
export class Actions {
  private ui = inject(Ui);
  private store = inject(Store);
  private router = inject(Router);

  private onIssues = () => !!this.ui.filters();
  private hasTarget = () => this.ui.targets().length > 0;
  private lifted = () => !!this.ui.nav?.lifted?.();
  private move = (dx: number, dy: number, extend = false) => () => this.ui.nav?.move(dx, dy, extend);

  readonly list: Action[] = [
    { id: 'status', name: 'Change status', keys: ['s'], group: 'Issue', when: this.hasTarget, run: () => this.ui.editField('status') },
    { id: 'priority', name: 'Change priority', keys: ['p'], group: 'Issue', when: this.hasTarget, run: () => this.ui.editField('priority') },
    { id: 'assignee', name: 'Assign to', keys: ['a'], group: 'Issue', when: this.hasTarget, run: () => this.ui.editField('assignee') },
    { id: 'label', name: 'Change labels', keys: ['l'], group: 'Issue', when: this.hasTarget, run: () => this.ui.editField('label') },
    { id: 'delete', name: 'Delete', keys: ['mod+backspace'], group: 'Issue', when: this.hasTarget, run: () => this.ui.remove() },
    { id: 'open', name: 'Open issue', keys: ['enter'], group: 'Issue', quiet: true, when: () => this.onIssues() && !this.lifted() && !!this.ui.activeId(), run: () => { const i = this.store.get(this.ui.activeId()!); if (i) this.ui.goTo(i); } },
    { id: 'select', name: 'Select issue', keys: ['x'], group: 'Issue', when: () => this.onIssues() && !!this.ui.activeId(), run: () => this.ui.toggleSelected(this.ui.activeId()!) },
    { id: 'create', name: 'New issue', keys: ['c'], group: 'Create', run: () => this.ui.compose() },
    { id: 'menu', name: 'Command menu', keys: ['mod+k'], group: 'View', quiet: true, run: () => { this.ui.picker.set(null); this.ui.commandOpen.update((v) => !v); } },
    { id: 'undo', name: 'Undo', keys: ['mod+z'], group: 'Edit', run: () => this.store.undo() },
    { id: 'redo', name: 'Redo', keys: ['shift+mod+z'], group: 'Edit', run: () => this.store.redo() },
    { id: 'issues', name: 'All issues', group: 'Go to', run: () => void this.router.navigate(['/team', TEAM.key, 'issues']) },
    { id: 'settings', name: 'Settings', group: 'Go to', run: () => void this.router.navigate(['/settings']) },
    { id: 'layout', name: 'Switch between list and board', keys: ['v'], group: 'View', when: this.onIssues, run: () => this.ui.setFilters({ view: this.ui.filters()!.view === 'list' ? 'board' : 'list' }) },
    { id: 'filter', name: 'Add a filter', keys: ['f'], group: 'View', when: this.onIssues, run: () => this.ui.addFilter(document.getElementById('add-filter')?.getBoundingClientRect() ?? null) },
    { id: 'search', name: 'Search this list', keys: ['/'], group: 'View', when: this.onIssues, run: () => setTimeout(() => document.getElementById('search')?.focus()) },
    { id: 'clear', name: 'Clear filters', group: 'View', when: this.onIssues, run: () => this.ui.clearFilters() },
    { id: 'theme', name: 'Switch light or dark theme', group: 'View', run: () => this.ui.theme.set(this.isDark() ? 'light' : 'dark') },
    { id: 'help', name: 'Keyboard shortcuts', keys: ['?'], group: 'View', run: () => this.ui.helpOpen.set(true) },
    { id: 'down', name: 'Next issue', keys: ['j', 'arrowdown'], group: 'View', quiet: true, when: this.onIssues, run: this.move(0, 1) },
    { id: 'up', name: 'Previous issue', keys: ['k', 'arrowup'], group: 'View', quiet: true, when: this.onIssues, run: this.move(0, -1) },
    { id: 'right', name: 'Next column', keys: ['arrowright'], group: 'View', quiet: true, when: this.onIssues, run: this.move(1, 0) },
    { id: 'left', name: 'Previous column', keys: ['arrowleft'], group: 'View', quiet: true, when: this.onIssues, run: this.move(-1, 0) },
    { id: 'extend-down', name: 'Select downwards', keys: ['shift+arrowdown'], group: 'View', quiet: true, when: this.onIssues, run: this.move(0, 1, true) },
    { id: 'extend-up', name: 'Select upwards', keys: ['shift+arrowup'], group: 'View', quiet: true, when: this.onIssues, run: this.move(0, -1, true) },
    { id: 'lift', name: 'Pick up or drop a card', keys: ['space'], group: 'View', quiet: true, when: () => !!this.ui.nav?.lift && !!this.ui.activeId(), run: () => (this.lifted() ? this.ui.nav!.drop!() : this.ui.nav!.lift!()) },
  ];

  available = () => this.list.filter((a) => !a.quiet && (a.when?.() ?? true));

  /** Returns true when the key was used. */
  handle(e: KeyboardEvent): boolean {
    if (e.isComposing || e.altKey) return false;
    const target = e.target as HTMLElement;
    const typing = !!target.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select');
    const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
    const mod = isMac ? e.metaKey : e.ctrlKey;
    if ((e.metaKey || e.ctrlKey) && !mod) return false;

    if (key === 'escape') {
      if (this.ui.closeTop()) return true;
      if (typing) { target.blur(); return true; }
      if (this.ui.openIssueId()) { history.length > 1 ? history.back() : this.list.find((a) => a.id === 'issues')!.run(); return true; }
      return false;
    }

    const shift = e.shiftKey && (key.length > 1 || mod);
    const combo = `${shift ? 'shift+' : ''}${mod ? 'mod+' : ''}${key}`;
    if (combo === 'mod+k') { this.list.find((a) => a.id === 'menu')!.run(); return true; }
    if (typing || this.ui.layer() !== 'page') return false;
    if (this.lifted() && !['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'space', 'enter'].includes(combo)) return false;
    if (this.lifted() && combo === 'enter') { this.ui.nav!.drop!(); return true; }
    // A focused button or link keeps its own Enter and Space.
    if ((key === 'enter' || key === 'space') && target.closest?.('a, button, input, summary')) return false;

    const action = this.list.find((a) => a.keys?.includes(combo) && (a.when?.() ?? true));
    if (!action) return false;
    action.run();
    return true;
  }

  private isDark() {
    const t = this.ui.theme();
    return t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  }
}
