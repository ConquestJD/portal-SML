import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AdminAvatarComponent } from '../avatar/admin-avatar.component';

/**
 * Tarjeta de una persona, como su carnet: la foto del valle, la cinta y el escudo del colegio, y su retrato.
 * Lo demás (botones y datos) va dentro de la etiqueta.
 */
@Component({
  selector: 'admin-record-card',
  standalone: true,
  imports: [AdminAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [attr.aria-label]="heading()">
      <div class="view"></div>
      <div class="ribbon"><img src="/images/login/escudo-sml-400.webp" alt="" width="400" height="487" /></div>
      <admin-avatar class="portrait" [initials]="initials()" [photo]="photo()" />
      <div class="body">
        <h2>{{ heading() }}</h2>
        <p class="line">{{ line() }}</p>
        <ng-content />
      </div>
    </article>
  `,
  styles: `
    :host { display: block; }
    article {
      overflow: hidden;
      border-radius: var(--sml-radius-sheet);
      background: var(--sml-paper);
      box-shadow: var(--sml-shadow-sheet);
    }
    .view {
      height: 7.5rem;
      background:
        linear-gradient(rgb(0 24 47 / 0) 40%, rgb(0 24 47 / 0.45)),
        url('/images/login/laguna-uspaccocha-1200.webp') 40% 12% / 150%;
    }
    .ribbon {
      position: relative;
      height: 0.875rem;
      border-block: 0.1875rem solid var(--sml-red-crest);
      box-sizing: content-box;
      background: var(--sml-blue-crest);
    }
    .ribbon img { position: absolute; top: -2.375rem; right: 1.5rem; width: 4rem; height: auto; }
    .portrait {
      --avatar: 6.5rem;
      position: relative;
      margin: -4.75rem 0 0 1.5rem;
      box-shadow: 0 0 0 4px #fff, 0 10px 24px -6px rgb(0 24 47 / 0.45);
    }
    .body { padding: 1rem 1.5rem 1.5rem; }
    h2 { margin: 0; color: var(--sml-ink); font: 600 1.5rem/1.2 var(--sml-font); letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: anywhere; }
    .line { min-height: 1.5rem; margin: 0.25rem 0 0; color: var(--sml-ink-soft); font: 400 1rem/1.5 var(--sml-font); }
  `,
})
export class AdminRecordCardComponent {
  readonly heading = input.required<string>();
  readonly line = input('');
  readonly initials = input('');
  readonly photo = input<string | null | undefined>(null);
}
