import { Component, computed, inject } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Router, RouterLink, RouterOutlet, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Actions, showKeys } from './core/actions';
import { TEAM } from './core/model';
import { Store } from './core/store';
import { Toasts } from './core/toasts';
import { Ui } from './core/ui';
import { CommandMenu } from './ui/command-menu';
import { Composer } from './ui/composer';
import { Icon } from './ui/icon';
import { Picker } from './ui/picker';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, CdkTrapFocus, CommandMenu, Composer, Icon, Picker],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <a class="skip" href="#main" (click)="$event.preventDefault(); main.focus()">Skip to content</a>
    <div class="shell">
      @if (ui.sidebarOpen()) { <div class="scrim sidebar-scrim" (click)="ui.sidebarOpen.set(false)"></div> }
      <nav class="sidebar" aria-label="Main" [class.open]="ui.sidebarOpen()">
        <div class="brand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.5 5v10L12 22l-8.5-5V7z" /><path d="M8 14.5l3-6 2 4 3-3" class="cut" /></svg><span>Waypoint</span></div>
        <button class="find" (click)="ui.sidebarOpen.set(false); ui.commandOpen.set(true)"><wp-icon name="search" /><span>Find or do anything</span><span class="keys">@for (k of menuKeys; track $index) { <kbd>{{ k }}</kbd> }</span></button>
        <a [routerLink]="home" [attr.aria-current]="current() === 'issues' ? 'page' : null" (click)="ui.sidebarOpen.set(false)"><wp-icon name="issues" />All issues</a>
        <h2>Views</h2>
        @for (v of store.views(); track v.id) { <a [routerLink]="['/views', v.id]" [attr.aria-current]="current() === v.id ? 'page' : null" (click)="ui.sidebarOpen.set(false)"><wp-icon name="view" /><span class="clip">{{ v.name }}</span></a> }
        @empty { <p class="hint">Filter the list, then choose Save view.</p> }
        <span class="grow"></span>
        <a routerLink="/settings" [attr.aria-current]="current() === 'settings' ? 'page' : null" (click)="ui.sidebarOpen.set(false)"><wp-icon name="settings" />Settings</a>
        <p class="hint">Clone Hackathon practice build</p>
      </nav>
      <main #main id="main" tabindex="-1"><router-outlet /></main>
    </div>

    @if (ui.composerOpen()) { <wp-composer /> }
    @if (ui.commandOpen()) { <wp-command-menu /> }
    @if (ui.helpOpen()) {
      <div class="scrim" (click)="ui.helpOpen.set(false)"></div>
      <div class="help" role="dialog" aria-modal="true" aria-labelledby="help-title" cdkTrapFocus cdkTrapFocusAutoCapture>
        <header><h2 id="help-title">Keyboard shortcuts</h2><button class="icon-btn" aria-label="Close" (click)="ui.helpOpen.set(false)"><wp-icon name="close" /></button></header>
        <dl class="shortcuts">@for (a of shortcuts; track a.id) { <div><dt>{{ a.name }}</dt><dd><span class="keys">@for (k of a.keys; track $index) { <kbd>{{ k }}</kbd> }</span></dd></div> }</dl>
      </div>
    }
    @if (ui.picker()) { <wp-picker /> }

    <div class="toasts">
      @for (t of toasts.items(); track t.id) {
        <div class="toast" [class.error]="t.tone === 'error'"><span>{{ t.text }}</span>
          @if (t.action) { <button (click)="toasts.act(t)">{{ t.action }}</button> }
          <button class="icon-btn" aria-label="Dismiss" (click)="toasts.dismiss(t.id)"><wp-icon name="close" /></button>
        </div>
      }
    </div>
  `,
})
export class App {
  protected ui = inject(Ui);
  protected store = inject(Store);
  protected toasts = inject(Toasts);
  private actions = inject(Actions);
  private router = inject(Router);
  protected home = ['/team', TEAM.key, 'issues'];
  protected menuKeys = showKeys('mod+k');
  protected shortcuts = this.actions.list.filter((a) => a.keys).map((a) => ({ id: a.id, name: a.name, keys: showKeys(a.keys![0]) }));
  private url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: '' });
  protected current = computed(() => {
    const tree = this.router.parseUrl(this.url());
    const first = tree.root.children['primary']?.segments[0]?.path;
    return first === 'team' ? (tree.queryParams['saved'] ?? 'issues') : first;
  });

  protected onKey(e: KeyboardEvent) {
    if (this.actions.handle(e)) { e.preventDefault(); e.stopPropagation(); }
  }
}
