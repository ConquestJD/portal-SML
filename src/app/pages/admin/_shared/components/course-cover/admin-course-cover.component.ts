import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { findSubjectByName, subjectCoverUrl } from '../../../../../shared/data/predefined-subjects';
import { SubjectCatalogService } from '../../../../../shared/data/subject-catalog.service';
import { resolveCourseCoverUrl } from '../../../../../shared/utils/course-cover';

/** Portada de una materia. El nombre va dentro de la etiqueta, sobre la foto. */
@Component({
  selector: 'admin-course-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="src()" alt="" loading="lazy" decoding="async" /><div><ng-content /></div>`,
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
    /* La sombra sube con el texto: un nombre de dos líneas se lee igual, y con uno corto se ve más foto */
    div {
      z-index: 2;
      align-self: end;
      min-width: 0;
      padding: 2rem 1rem 0.75rem;
      background: linear-gradient(transparent, rgb(0 24 47 / 0.74) 2rem, rgb(0 24 47 / 0.9));
    }
    @media (prefers-reduced-motion: reduce) { img { transition: none; } }
  `,
})
export class AdminCourseCoverComponent {
  private readonly catalog = inject(SubjectCatalogService);

  readonly name = input.required<string>();
  /** Sin foto se usa la elegida en Configuración para esa materia; si no está ahí, la que más se le parezca. */
  readonly photo = input('');
  protected readonly src = computed(() => {
    const subject = this.catalog.findByName(this.name()) ?? findSubjectByName(this.name());
    return this.photo() || (subject ? subjectCoverUrl(subject) : resolveCourseCoverUrl({ name: this.name() }));
  });
}
