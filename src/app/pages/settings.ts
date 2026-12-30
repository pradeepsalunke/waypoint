import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, showKeys } from '../core/actions';
import { TEAM } from '../core/model';
import { Store } from '../core/store';
import { Toasts } from '../core/toasts';
import { Ui, type Theme } from '../core/ui';
import { Icon } from '../ui/icon';

@Component({
  selector: 'wp-settings',
  imports: [Icon],
  host: { class: 'page' },
  template: `
    <header class="topbar"><button class="icon-btn only-small" aria-label="Open menu" (click)="ui.sidebarOpen.set(true)"><wp-icon name="menu" /></button><h1>Settings</h1></header>
    <div class="settings">
      <section><h2>Theme</h2>
        <div class="segmented" role="group" aria-label="Theme">@for (t of themes; track t) { <button [attr.aria-pressed]="ui.theme() === t" (click)="ui.theme.set(t)">{{ t === 'system' ? 'Match device' : t === 'light' ? 'Light' : 'Dark' }}</button> }</div>
      </section>
      <section><h2>Test it</h2>
        <p>These help you check how the app behaves when things get difficult.</p>
        <label class="switch"><input type="checkbox" role="switch" [checked]="store.failSaves()" (change)="store.failSaves.set($any($event.target).checked)" /><span>Make every save fail<small>Changes should roll back and offer “Try again”.</small></span></label>
        <div class="setting"><span>Load 5,000 issues<small>Replaces the issues in this browser.</small></span><button class="btn" [disabled]="busy()" (click)="load(true)">Load 5,000</button></div>
        <div class="setting"><span>Reset demo data<small>Brings back the original 36 issues and removes your changes.</small></span><button class="btn" [disabled]="busy()" (click)="load(false)">Reset</button></div>
      </section>
      <section><h2>Keyboard shortcuts</h2>
        <dl class="shortcuts">@for (a of shortcuts; track a.id) { <div><dt>{{ a.name }}</dt><dd>@for (combo of a.combos; track $index) { @if ($index) { <span class="muted">or</span> } <span class="keys">@for (k of combo; track $index) { <kbd>{{ k }}</kbd> }</span> }</dd></div> }</dl>
      </section>
      <section><h2>About this build</h2>
        <p>Waypoint is a practice build by Team DataForge for the Clone Hackathon. It rebuilds the way a fast issue tracker behaves, using our own code, design and icons. It is not connected to Linear, and Ferryline is an invented company.</p>
        <p>Claude Code wrote most of the code under Pradeep Salunke’s direction. Everything you change stays in this browser.</p>
      </section>
    </div>
  `,
})
export class Settings {
  protected ui = inject(Ui);
  protected store = inject(Store);
  private toasts = inject(Toasts);
  private router = inject(Router);
  protected themes: Theme[] = ['system', 'light', 'dark'];
  protected busy = signal(false);
  protected shortcuts = inject(Actions).list.filter((a) => a.keys).map((a) => ({ id: a.id, name: a.name, combos: a.keys!.map(showKeys) }));

  protected async load(many: boolean) {
    this.busy.set(true);
    try {
      await (many ? this.store.loadMany() : this.store.reset());
      this.toasts.show(many ? 'Loaded 5,000 issues' : 'Demo data reset');
      void this.router.navigate(['/team', TEAM.key, 'issues']);
    } catch {
      this.toasts.show('That didn’t work. Your issues are unchanged.', { tone: 'error', action: 'Try again', run: () => void this.load(many) });
    }
    this.busy.set(false);
  }
}
