import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, input, output, viewChild,
} from '@angular/core';

let nextId = 0;

/**
 * Ventana para completar una acción. Usa `<dialog>` del navegador: retiene el foco, se cierra con Escape
 * y lo devuelve a donde estaba. No se cierra con un clic fuera, para no perder lo escrito.
 */
@Component({
  selector: 'admin-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog [attr.aria-labelledby]="id" [class.wide]="wide()" (close)="closed.emit()">
      <header>
        <h2 [id]="id">{{ heading() }}</h2>
        <button type="button" (click)="closed.emit()">Cerrar</button>
      </header>
      <div class="body"><ng-content /></div>
    </dialog>
  `,
  styles: [`
    dialog {
      box-sizing: border-box;
      width: min(30rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 2rem);
      margin: auto;
      padding: 0;
      overflow: auto;
      border: 0;
      border-radius: var(--sml-radius-sheet);
      background: #fff;
      box-shadow: 0 2rem 5rem rgb(0 24 47 / 0.35);
      color: var(--sml-ink);
      font: 400 1rem/1.5 var(--sml-font);
    }
    dialog.wide { width: min(38rem, calc(100vw - 2rem)); }
    dialog::backdrop { background: rgb(0 24 47 / 0.6); }
    header {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1.25rem 1rem 1.125rem 1.75rem;
      background:
        linear-gradient(var(--sml-red-crest) 3px, var(--sml-blue-crest) 3px 9px, var(--sml-red-crest) 9px) 0 100% / 100% 12px no-repeat,
        linear-gradient(115deg, var(--sml-blue-night), var(--sml-blue));
      padding-bottom: calc(1.125rem + 12px);
    }
    h2 { margin: 0; font: var(--sml-title-weight) 1.5rem/1.25 var(--sml-font); letter-spacing: -0.02em; color: #fff; }
    header button {
      min-height: 2.75rem;
      padding: 0 0.75rem;
      border: 0;
      border-radius: var(--sml-radius);
      background: none;
      color: #fff;
      font: 500 1rem var(--sml-font);
      cursor: pointer;
    }
    header button:hover { background: rgb(255 255 255 / 0.14); }
    header button:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }
    .body { padding: 1.5rem 1.75rem 1.75rem; }
    @media (max-width: 480px) { header { padding-left: 1.25rem; } .body { padding: 1.25rem; } }
  `],
})
export class AdminDialogComponent implements AfterViewInit, OnDestroy {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = document.activeElement as HTMLElement | null;
  protected readonly id = `admin-dialog-${++nextId}`;

  readonly heading = input.required<string>();
  readonly wide = input(false);
  readonly closed = output<void>();

  ngAfterViewInit() {
    const dialog = this.dialog().nativeElement;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector<HTMLElement>('[autofocus], input:not([type=hidden]), select, textarea')?.focus();
  }

  ngOnDestroy() {
    // Después de pintar: el botón que la abrió puede seguir desactivado mientras termina la acción.
    setTimeout(() => {
      if (this.opener?.isConnected && document.activeElement === document.body) this.opener.focus();
    });
  }
}
