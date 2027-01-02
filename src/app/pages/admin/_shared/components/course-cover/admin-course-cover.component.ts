import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { findSubjectByName, subjectCoverUrl } from '../../../../../shared/data/predefined-subjects';
import { SubjectCatalogService } from '../../../../../shared/data/subject-catalog.service';
import { resolveCourseCoverUrl } from '../../../../../shared/utils/course-cover';

/** Foto de una materia. El nombre va dentro de la etiqueta y sale debajo. */
@Component({
  selector: 'admin-course-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="src()" alt="" loading="lazy" decoding="async" /><div><ng-content /></div>`,
  styles: `
    :host { display: block; }
    img { display: block; width: 100%; height: auto; aspect-ratio: var(--cover-ratio, 16 / 9); object-fit: cover; }
    div { padding: 0.875rem 1rem 0; color: var(--sml-ink); }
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
