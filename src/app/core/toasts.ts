import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Injectable, inject, signal } from '@angular/core';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
  action?: string;
  run?: () => void;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  private live = inject(LiveAnnouncer);
  private next = 1;
  readonly items = signal<Toast[]>([]);

  show(text: string, options: Partial<Omit<Toast, 'id' | 'text'>> = {}) {
    const toast: Toast = { id: this.next++, text, tone: 'info', ...options };
    this.items.update((t) => [...t.slice(-2), toast]);
    void this.live.announce(text, toast.tone === 'error' ? 'assertive' : 'polite');
    setTimeout(() => this.dismiss(toast.id), toast.run ? 9000 : 3500);
  }

  dismiss = (id: number) => this.items.update((t) => t.filter((x) => x.id !== id));

  act(toast: Toast) {
    this.dismiss(toast.id);
    toast.run?.();
  }
}
