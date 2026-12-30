import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';
import { TEAM } from './core/model';
import { Store } from './core/store';
import { IssuePage } from './pages/issue';
import { Issues } from './pages/issues';
import { Settings } from './pages/settings';

const home = `team/${TEAM.key}/issues`;

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: home },
  { path: home, component: Issues, title: 'Issues · Waypoint' },
  { path: 'issue/:id', component: IssuePage, title: (r) => `${r.params['id']} · Waypoint` },
  {
    path: 'views/:id',
    component: Issues,
    // A saved view is a stored set of filters, so it opens as an ordinary filtered URL.
    canActivate: [
      async (r: { params: Record<string, string> }) => {
        const store = inject(Store);
        const router = inject(Router);
        await store.loaded;
        const view = store.views().find((v) => v.id === r.params['id']);
        return router.createUrlTree(['/team', TEAM.key, 'issues'], { queryParams: view ? { ...view.query, saved: view.id } : {} });
      },
    ],
  },
  { path: 'settings', component: Settings, title: 'Settings · Waypoint' },
  { path: '**', redirectTo: home },
];
