import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AdminAvatarComponent } from '../avatar/admin-avatar.component';

/**
 * Tarjeta de una persona: su retrato junto al escudo del colegio, el nombre y dónde está.
 * Lo demás (botones y datos) va dentro de la etiqueta.
 */
@Component({
  selector: 'admin-record-card',
  standalone: true,
  imports: [AdminAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [attr.aria-label]="heading()">
      <header>
        <admin-avatar class="portrait" [initials]="initials()" [photo]="photo()" />
        <img src="/images/login/escudo-sml-400.webp" alt="" width="400" height="487" />
        <h2>{{ heading() }}</h2>
        <p>{{ line() }}</p>
      </header>
      <div class="body"><ng-content /></div>
    </article>
  `,
  styles: `
    :host { display: block; }
    article { overflow: hidden; border: 1px solid var(--sml-line); border-radius: var(--sml-radius-sheet); background: var(--sml-paper); }
    header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      padding: 1.5rem 1.5rem 1.25rem;
      background: var(--sml-mist);
    }
    header > :nth-child(n + 3) { grid-column: 1 / -1; }
    .portrait { --avatar: 6rem; }
    img { width: 2.25rem; height: auto; }
    h2 { margin: 1rem 0 0; color: var(--sml-blue); font: 500 1.5rem/1.2 var(--sml-font); letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: anywhere; }
    p { min-height: 1.5rem; margin: 0.25rem 0 0; color: var(--sml-ink-soft); font: 400 1rem/1.5 var(--sml-font); }
    .body { padding: 0.25rem 1.5rem 1.5rem; }
    .body:empty { display: none; }
  `,
})
export class AdminRecordCardComponent {
  readonly heading = input.required<string>();
  readonly line = input('');
  readonly initials = input('');
  readonly photo = input<string | null | undefined>(null);
}
