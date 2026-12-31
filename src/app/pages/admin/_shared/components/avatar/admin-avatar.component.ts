import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AdminIconComponent } from '../icon/admin-icon.component';

/** Retrato circular de una persona: su foto o, si no tiene, sus iniciales. El tamaño se da con `--avatar`. */
@Component({
  selector: 'admin-avatar',
  standalone: true,
  imports: [AdminIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `@if (photo()) { <img [src]="photo()" alt="" loading="lazy" /> } @else if (initials()) { {{ initials() }} } @else { <admin-icon name="person" /> }`,
  styles: `
    :host {
      flex: none;
      display: grid;
      place-items: center;
      width: var(--avatar, 2.75rem);
      height: var(--avatar, 2.75rem);
      overflow: hidden;
      border-radius: 50%;
      background: var(--sml-blue);
      color: #fff;
      font: 600 calc(var(--avatar, 2.75rem) * 0.35)/1 var(--sml-font);
      letter-spacing: 0.01em;
    }
    admin-icon { width: 50%; height: 50%; color: var(--sml-on-blue); }
    img { width: 100%; height: 100%; object-fit: cover; }
  `,
})
export class AdminAvatarComponent {
  readonly initials = input('');
  readonly photo = input<string | null | undefined>(null);
}
