import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface Notice {
  text: string;
  error?: boolean;
}

/** Resultado de una acción, siempre a la vista aunque la página esté desplazada. */
@Component({
  selector: 'admin-toast',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (notice(); as result) {
      <p class="sml-notice toast" [class.sml-notice--error]="result.error" [class.sml-notice--info]="!result.error"
         [attr.role]="result.error ? 'alert' : 'status'">
        {{ result.text }} <button type="button" class="sml-link" (click)="closed.emit()">Cerrar</button>
      </p>
    }
  `,
  styles: [`
    .toast {
      position: fixed;
      inset: auto 1rem 1.25rem;
      z-index: 1100;
      width: fit-content;
      max-width: min(36rem, calc(100vw - 2rem));
      margin: 0 auto;
      align-items: center;
      box-shadow: 0 1rem 2.5rem rgb(0 24 47 / 0.22);
    }
    .sml-link { min-height: 1.75rem; color: inherit; }
  `],
})
export class AdminToastComponent {
  readonly notice = input<Notice | null>(null);
  readonly closed = output<void>();
}
