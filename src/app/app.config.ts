import { type ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { Store } from './core/store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash URLs let every deep link work on a plain static host.
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
    provideAppInitializer(() => { inject(Store).load(); }),
  ],
};
