import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';

/** Datos de acceso que el administrador debe entregar a una persona. */
export interface AccessInfo {
  title: string;
  username: string;
  password: string;
}

/**
 * Muestra una contraseña temporal recién creada. El servidor no la vuelve a enseñar,
 * así que solo se cierra con el botón: un clic fuera no la hace desaparecer.
 */
@Component({
  selector: 'admin-access-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (access(); as a) {
      <div class="access-overlay">
        <div class="access-card" role="dialog" aria-modal="true" aria-labelledby="access-dialog-title">
          <h2 id="access-dialog-title">{{ a.title }}</h2>
          <p class="access-card__lead">
            Entrega estos datos a la persona. La contraseña solo se muestra ahora y tendrá que cambiarla al entrar.
          </p>
          <dl>
            <div>
              <dt>Usuario</dt>
              <dd>{{ a.username }}</dd>
            </div>
            <div>
              <dt>Contraseña temporal</dt>
              <dd class="access-card__password">{{ a.password }}</dd>
            </div>
          </dl>
          <p class="access-card__status" role="status">{{ status() }}</p>
          <div class="access-card__foot">
            <button #copyButton type="button" class="sml-button sml-button--quiet" (click)="copy(a)">Copiar datos</button>
            <button type="button" class="sml-button sml-button--compact" (click)="closed.emit()">Ya los guardé</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .access-overlay {
      position: fixed; inset: 0; z-index: 1100; padding: 1rem;
      display: grid; place-items: center; background: rgb(0 24 47 / 0.6);
    }
    .access-card {
      box-sizing: border-box; width: min(30rem, 100%); max-height: 100%; padding: 0 1.75rem 1.75rem; overflow: auto;
      border-radius: var(--sml-radius-sheet); background: #fff; box-shadow: 0 2rem 5rem rgb(0 24 47 / 0.35);
      color: var(--sml-ink); font: 400 1rem/1.5 var(--sml-font);
    }
    /* La misma cabecera de las demás ventanas: azul, con la cinta del escudo */
    h2 {
      margin: 0 -1.75rem; padding: 1.5rem 1.75rem calc(1.375rem + 12px); color: #fff;
      font: var(--sml-title-weight) 1.5rem/1.25 var(--sml-font); letter-spacing: -0.02em;
      background:
        linear-gradient(var(--sml-red-crest) 3px, var(--sml-blue-crest) 3px 9px, var(--sml-red-crest) 9px) 0 100% / 100% 12px no-repeat,
        linear-gradient(115deg, var(--sml-blue-night), var(--sml-blue));
    }
    .access-card__lead { margin: 1.5rem 0 1.25rem; color: var(--sml-ink-soft); }
    dl { display: grid; gap: 1rem; margin: 0; padding: 1.125rem 1.25rem; border-radius: var(--sml-radius); background: var(--sml-blue-wash); }
    dt { font-size: 0.9375rem; color: var(--sml-ink-soft); }
    dd { margin: 0.125rem 0 0; font-size: 1.125rem; font-weight: 600; overflow-wrap: anywhere; user-select: all; }
    .access-card__password { font-family: ui-monospace, Consolas, monospace; font-size: 1.375rem; }
    .access-card__status { min-height: 1.5rem; margin: 0.75rem 0; color: var(--sml-blue); }
    .access-card__foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.75rem; }
  `],
})
export class AdminAccessDialogComponent {
  readonly access = input<AccessInfo | null>(null);
  readonly closed = output<void>();

  readonly status = signal('');
  private readonly copyButton = viewChild<ElementRef<HTMLButtonElement>>('copyButton');

  constructor() {
    effect(() => {
      if (this.access()) this.status.set('');
      this.copyButton()?.nativeElement.focus();
    });
  }

  async copy(a: AccessInfo) {
    try {
      await navigator.clipboard.writeText(`Usuario: ${a.username}\nContraseña temporal: ${a.password}`);
      this.status.set('Copiado.');
    } catch {
      this.status.set('No se pudo copiar. Selecciona la contraseña y cópiala a mano.');
    }
  }
}
