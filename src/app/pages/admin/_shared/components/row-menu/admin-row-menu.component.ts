import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';

const LIST_HEIGHT = 220;

/** Acciones poco frecuentes de una fila. Los botones van dentro con la clase `sml-menu-item`. */
@Component({
  selector: 'admin-row-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'closeOutside($event)',
    '(focusout)': 'leave($event)',
    '(keydown.escape)': 'close(true)',
    '(keydown.arrowdown)': 'move($event, 1)',
    '(keydown.arrowup)': 'move($event, -1)',
  },
  template: `
    <button #trigger type="button" class="trigger" [attr.aria-label]="label()" [attr.aria-expanded]="open()"
            [disabled]="disabled()" (click)="toggle()">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <circle cx="4" cy="10" r="1.75" /><circle cx="10" cy="10" r="1.75" /><circle cx="16" cy="10" r="1.75" />
      </svg>
    </button>
    <div class="list" [class.list--up]="upwards()" [hidden]="!open()" (click)="close(true)"><ng-content /></div>
  `,
  styles: [`
    :host { position: relative; display: inline-block; }
    .trigger {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border: 0;
      border-radius: var(--sml-radius);
      background: none;
      color: var(--sml-blue);
      cursor: pointer;
    }
    .trigger:hover, .trigger[aria-expanded='true'] { background: var(--sml-blue-wash); }
    .trigger:focus-visible { outline: 3px solid var(--sml-blue); outline-offset: -1px; }
    .trigger:disabled { opacity: 0.4; cursor: progress; }
    .list {
      position: absolute;
      top: calc(100% + 0.25rem);
      right: 0;
      z-index: 5;
      min-width: 12.5rem;
      padding: 0.375rem 0;
      border-radius: var(--sml-radius);
      background: #fff;
      box-shadow: 0 1rem 2.5rem rgb(0 24 47 / 0.22), 0 0 0 1px var(--sml-line);
      text-align: left;
    }
    .list--up { top: auto; bottom: calc(100% + 0.25rem); }
    .list[hidden] { display: none; }
  `],
})
export class AdminRowMenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  readonly label = input.required<string>();
  readonly disabled = input(false);
  protected readonly open = signal(false);
  protected readonly upwards = signal(false);

  protected toggle() {
    const { bottom } = this.trigger().nativeElement.getBoundingClientRect();
    this.upwards.set(bottom + LIST_HEIGHT > window.innerHeight && bottom > LIST_HEIGHT);
    this.open.update(open => !open);
  }

  /** El foco vuelve al botón: así el teclado, o la ventana que abra la acción, no pierde el lugar. */
  protected close(returnFocus = false) {
    if (this.open() && returnFocus) this.trigger().nativeElement.focus();
    this.open.set(false);
  }

  protected closeOutside(event: Event) {
    if (this.open() && !this.host.contains(event.target as Node)) this.close();
  }

  protected leave(event: FocusEvent) {
    if (event.relatedTarget && !this.host.contains(event.relatedTarget as Node)) this.close();
  }

  protected move(event: Event, step: number) {
    if (!this.open()) return;
    event.preventDefault();
    const items = [...this.host.querySelectorAll<HTMLElement>('.sml-menu-item:not(:disabled)')];
    const next = items.indexOf(document.activeElement as HTMLElement) + step;
    items[(next + items.length) % items.length]?.focus();
  }
}
