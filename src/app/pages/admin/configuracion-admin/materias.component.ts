import { ChangeDetectionStrategy, Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, CourseItem } from '../../../services/admin.service';
import { PredefinedSubject, SchoolLevel } from '../../../shared/data/predefined-subjects';
import { SubjectCatalogService } from '../../../shared/data/subject-catalog.service';
import { COURSE_COVER_LIBRARY, CourseCoverSubject, courseCoverSrc, resolveCourseSubject } from '../../../shared/utils/course-cover';
import {
  AdminCourseCoverComponent, AdminDialogComponent, AdminIconComponent, AdminRowMenuComponent, Notice, plain, serverMessage, subjectColor,
} from '../_shared';
import { LEVELS, coursesOf, coverageOf, unlistedSubjects } from './configuracion.data';

/** Colores que se distinguen entre sí en el horario, ya oscurecidos para llevar texto blanco. */
const COLORS = [
  { hex: '#003366', label: 'Azul marino' }, { hex: '#2a6b9a', label: 'Azul' }, { hex: '#0f766e', label: 'Verde azulado' },
  { hex: '#1a6b4a', label: 'Verde' }, { hex: '#8b5a2b', label: 'Marrón' }, { hex: '#c41e3a', label: 'Rojo' },
  { hex: '#9a3d5c', label: 'Guinda' }, { hex: '#6b4c9a', label: 'Morado' }, { hex: '#4a5568', label: 'Gris' },
];

interface Draft {
  id: string;
  name: string;
  codePrefix: string;
  color: string;
  coverKey: CourseCoverSubject;
  levels: SchoolLevel[];
}

/** Materias que se pueden elegir al crear un curso, y en qué grados falta cada una. */
@Component({
  selector: 'app-materias',
  standalone: true,
  imports: [FormsModule, AdminCourseCoverComponent, AdminDialogComponent, AdminIconComponent, AdminRowMenuComponent],
  templateUrl: './materias.component.html',
  styleUrl: './materias.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MateriasComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly catalog = inject(SubjectCatalogService);

  readonly notice = output<Notice>();

  protected readonly levels = LEVELS;
  /** `null` si todavía no llegan o no se pudieron cargar: la lista sirve igual, sin las cuentas. */
  private readonly courses = signal<CourseItem[] | null>(null);
  protected readonly counted = computed(() => this.courses() !== null);
  protected readonly failed = signal(false);

  protected readonly rows = computed(() => {
    const courses = this.courses() ?? [];
    return [...this.catalog.subjects()].sort((a, b) => a.name.localeCompare(b.name, 'es')).map(subject => ({
      subject,
      photo: courseCoverSrc(subject.coverKey),
      color: subjectColor(subject.name, subject.color),
      levels: LEVELS.map(level => ({ ...level, ...coverageOf(subject, level.id, courses) })),
    }));
  });
  protected readonly unlisted = computed(() => unlistedSubjects(this.catalog.subjects(), this.courses() ?? []));

  ngOnInit() {
    this.loadCourses();
  }

  protected loadCourses() {
    this.failed.set(false);
    this.admin.getAllCourses().subscribe({
      next: ({ data }) => this.courses.set(data ?? []),
      error: () => this.failed.set(true),
    });
  }

  // ── Crear o editar ──────────────────────────────────────────────────────────

  protected readonly draft = signal<Draft | null>(null);
  protected readonly errors = signal<{ name?: string; codePrefix?: string; levels?: string; save?: string }>({});
  protected readonly saving = signal(false);
  private codeTouched = false;
  private photoTouched = false;

  protected readonly covers = COURSE_COVER_LIBRARY.map(cover => ({ ...cover, src: courseCoverSrc(cover.key) }));
  protected readonly photo = computed(() => courseCoverSrc(this.draft()?.coverKey ?? 'general'));
  protected readonly color = computed(() => subjectColor('', this.draft()?.color));
  protected readonly colors = computed(() => {
    const own = this.original()?.color;
    const list = own && !COLORS.some(color => color.hex === own.toLowerCase()) ? [{ hex: own, label: 'El que tiene ahora' }, ...COLORS] : COLORS;
    return list.map(color => ({ ...color, shown: subjectColor('', color.hex) }));
  });
  protected readonly sample = computed(() => {
    const draft = this.draft();
    return draft?.codePrefix ? `${draft.codePrefix}-${{ inicial: '3A', primaria: '1P', secundaria: '1S' }[draft.levels[0] ?? 'primaria']}` : '';
  });
  private readonly original = computed(() => this.catalog.subjects().find(subject => subject.id === this.draft()?.id));
  /** Los cursos guardan su propio nombre: cambiar la materia no los toca. */
  protected readonly renamed = computed(() => {
    const before = this.original();
    const draft = this.draft();
    if (!before || !draft?.name.trim() || plain(before.name) === plain(draft.name.trim())) return '';
    const count = coursesOf(before.name, this.courses() ?? []).length;
    return count ? `${count === 1 ? 'El curso ya creado conserva' : `Los ${count} cursos ya creados conservan`} el nombre ${before.name}.` : '';
  });

  edit(subject?: PredefinedSubject) {
    this.errors.set({});
    this.codeTouched = !!subject;
    this.photoTouched = !!subject;
    this.draft.set(subject ? { ...subject, levels: [...subject.levels] }
      : { id: '', name: '', codePrefix: '', color: COLORS[0].hex, coverKey: 'general', levels: ['primaria', 'secundaria'] });
  }

  protected add(name: string) {
    this.edit();
    this.rename(name);
  }

  protected close() {
    this.draft.set(null);
  }

  protected rename(name: string) {
    this.errors.update(({ name: _, ...rest }) => rest);
    this.draft.update(draft => draft && {
      ...draft, name,
      codePrefix: this.codeTouched ? draft.codePrefix : this.freeCode(name),
      coverKey: this.photoTouched ? draft.coverKey : resolveCourseSubject(name),
    });
  }

  protected setCode(value: string) {
    this.codeTouched = true;
    this.errors.update(({ codePrefix: _, ...rest }) => rest);
    this.draft.update(draft => draft && { ...draft, codePrefix: value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) });
  }

  protected setPhoto(coverKey: CourseCoverSubject) {
    this.photoTouched = true;
    this.draft.update(draft => draft && { ...draft, coverKey });
  }

  protected setColor(color: string) {
    this.draft.update(draft => draft && { ...draft, color });
  }

  protected toggleLevel(level: SchoolLevel, on: boolean) {
    this.errors.update(({ levels: _, ...rest }) => rest);
    this.draft.update(draft => draft && { ...draft, levels: LEVELS.map(({ id }) => id).filter(id => id === level ? on : draft.levels.includes(id)) });
  }

  private ownerOf(code: string, except: string) {
    return this.catalog.subjects().find(subject => subject.codePrefix === code && subject.id !== except);
  }

  /** Tres letras del nombre, o cuatro si ya las usa otra: dos cursos no pueden tener el mismo código. */
  private freeCode(name: string): string {
    const letters = plain(name).replace(/[^a-z]/g, '').toUpperCase();
    return [letters.slice(0, 3), letters.slice(0, 4)].find(code => code.length > 1 && !this.ownerOf(code, '')) ?? '';
  }

  protected save() {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    const name = draft.name.trim();
    const subjects = this.catalog.subjects();
    const sameName = subjects.some(subject => subject.id !== draft.id && plain(subject.name) === plain(name));
    // Un código repetido de antes no impide guardar otra cosa
    const owner = draft.codePrefix !== this.original()?.codePrefix ? this.ownerOf(draft.codePrefix, draft.id) : undefined;
    const errors = {
      ...(!name ? { name: 'Escribe el nombre de la materia.' } : sameName ? { name: 'Ya hay una materia con ese nombre.' } : {}),
      ...(!draft.codePrefix ? { codePrefix: 'Escribe de 2 a 4 letras.' } : owner ? { codePrefix: `Ya lo usa ${owner.name}.` } : {}),
      ...(!draft.levels.length ? { levels: 'Elige al menos un nivel.' } : {}),
    };
    this.errors.set(errors);
    if (Object.keys(errors).length) return;

    const saved = this.catalog.normalize({ ...draft, name, id: draft.id || this.freeId(name) });
    this.store(draft.id ? subjects.map(subject => subject.id === saved.id ? saved : subject) : [...subjects, saved],
      draft.id ? `Se guardó ${name}.` : `Se agregó ${name}. Ya se puede elegir al crear un curso.`);
  }

  /** El servidor descarta una materia con el identificador de otra, y una renombrada conserva el suyo. */
  private freeId(name: string): string {
    const base = this.catalog.slug(name);
    const used = new Set(this.catalog.subjects().map(subject => subject.id));
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    return id;
  }

  protected remove(subject: PredefinedSubject) {
    const count = coursesOf(subject.name, this.courses() ?? []).length;
    const kept = count ? ` ${count === 1 ? 'Su curso sigue' : `Sus ${count} cursos siguen`} igual, pero no se podrán crear más.` : '';
    if (!confirm(`¿Quitar ${subject.name} de las materias?${kept}`)) return;
    this.store(this.catalog.subjects().filter(({ id }) => id !== subject.id), `Se quitó ${subject.name}.`);
  }

  private store(subjects: PredefinedSubject[], text: string) {
    this.saving.set(true);
    this.catalog.save(subjects).subscribe({
      next: () => {
        this.saving.set(false);
        this.close();
        this.notice.emit({ text });
      },
      error: err => {
        this.saving.set(false);
        const reason = serverMessage(err) || 'No se pudo guardar. Vuelve a intentarlo.';
        if (this.draft()) this.errors.set({ save: reason });
        else this.notice.emit({ text: reason, error: true });
      },
    });
  }
}
