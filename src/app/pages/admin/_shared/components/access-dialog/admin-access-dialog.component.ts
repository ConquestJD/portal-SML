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
            <button #copyButton type="button" class="btn btn--line" (click)="copy(a)">Copiar datos</button>
            <button type="button" class="btn btn--solid" (click)="closed.emit()">Ya los guardé</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host { --navy: #003366; --muted: #5c6b7e; font-family: 'Figtree', 'Segoe UI', sans-serif; }
    .access-overlay {
      position: fixed; inset: 0; z-index: 1100; padding: 1rem;
      display: grid; place-items: center; background: rgba(0 21 40 / .55);
    }
    .access-card { width: min(28rem, 100%); padding: 1.5rem; background: #fff; }
    h2 { margin: 0; font-family: 'Newsreader', Georgia, serif; font-size: 1.4rem; color: var(--navy); }
    .access-card__lead { margin: .5rem 0 1rem; font-size: .9rem; line-height: 1.45; color: var(--muted); }
    dl { margin: 0; display: grid; gap: .85rem; padding: 1rem; background: #eef2f7; }
    dt { font-size: .75rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
    dd { margin: .2rem 0 0; font-weight: 600; color: #0f1c2e; overflow-wrap: anywhere; user-select: all; }
    .access-card__password { font-family: ui-monospace, Consolas, monospace; font-size: 1.2rem; letter-spacing: .04em; }
    .access-card__status { min-height: 1.2rem; margin: .6rem 0; font-size: .85rem; color: var(--navy); }
    .access-card__foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
    .btn { min-height: 2.5rem; padding: .55rem 1.15rem; border: 1px solid var(--navy); font: inherit; font-size: .85rem; font-weight: 600; cursor: pointer; }
    .btn--line { background: #fff; color: var(--navy); }
    .btn--solid { background: var(--navy); color: #fff; }
    .btn:focus-visible { outline: 2px solid var(--navy); outline-offset: 2px; }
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
