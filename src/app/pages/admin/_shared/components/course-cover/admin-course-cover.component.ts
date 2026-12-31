import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { findSubjectByName, subjectCoverUrl } from '../../../../../shared/data/predefined-subjects';
import { resolveCourseCoverUrl } from '../../../../../shared/utils/course-cover';

/** Portada de una materia. El nombre va dentro de la etiqueta, sobre la foto. */
@Component({
  selector: 'admin-course-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="src()" alt="" loading="lazy" decoding="async" /><i></i><div><ng-content /></div>`,
  styles: `
    /* Sin posiciones: así un enlace de dentro puede extenderse a toda la tarjeta que lo contiene */
    :host {
      display: grid;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      aspect-ratio: var(--cover-ratio, 16 / 9);
      overflow: hidden;
      background: var(--sml-blue-deep);
      color: #fff;
    }
    :host > * { grid-area: 1 / 1; }
    img { width: 100%; height: 100%; object-fit: cover; scale: var(--zoom, 1); transition: scale 0.5s var(--sml-ease); }
    /* La foto se ve arriba; abajo, el azul del colegio deja leer el nombre */
    i { z-index: 1; background: linear-gradient(rgb(0 24 47 / 0.1) 20%, rgb(0 24 47 / 0.66) 64%, rgb(0 24 47 / 0.9)); }
    div { z-index: 2; align-self: end; min-width: 0; padding: 0.75rem 1rem; }
    @media (prefers-reduced-motion: reduce) { img { transition: none; } }
  `,
})
export class AdminCourseCoverComponent {
  readonly name = input.required<string>();
  /** Foto elegida en Configuración. Sin ella, la de esa materia en el plan de estudios o la que más se le parezca. */
  readonly photo = input('');
  protected readonly src = computed(() => {
    const subject = findSubjectByName(this.name());
    return this.photo() || (subject ? subjectCoverUrl(subject) : resolveCourseCoverUrl({ name: this.name() }));
  });
}
