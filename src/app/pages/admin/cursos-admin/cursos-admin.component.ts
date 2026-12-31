import { Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AcademicYearItem, AdminService, AssignmentItem, CourseItem, activeAcademicYear } from '../../../services/admin.service';
import { GRADE_ORDER, gradeLevel } from '../../../shared/utils/grade-progression';
import {
  AdminCourseCoverComponent, AdminWeekComponent, Notice, PEOPLE_SHARED, WeekBlock, compareGrades, duration, fullName, initials,
  joinWords, keepFilters, matchesWords, personName, plural, serverMessage, subjectColor, takeNotice, weekMinutes, whenTaught,
} from '../_shared';

interface Teacher {
  name: string;
  initials: string;
  /** "Sección A", solo si el curso se dicta en varias. */
  sections: string;
}

interface Row {
  id: string;
  name: string;
  code: string;
  grade: string;
  teachers: Teacher[];
  when: string[];
  item: CourseItem;
}

const NO_GRADE = 'Sin grado';
const LEVELS = ['Inicial', 'Primaria', 'Secundaria'];

/** Qué cursos entran en cada vista. */
const VIEWS: { id: string; label: string; has: (row: Row) => boolean; alert?: boolean }[] = [
  { id: '', label: 'Todos', has: () => true },
  { id: 'sin-profesor', label: 'Sin profesor', has: row => !row.teachers.length, alert: true },
  { id: 'sin-horario', label: 'Sin horario', has: row => !row.when.length, alert: true },
];

@Component({
  selector: 'app-cursos-admin',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminCourseCoverComponent, AdminWeekComponent, ...PEOPLE_SHARED],
  templateUrl: './cursos-admin.component.html',
  styleUrl: './cursos-admin.component.css',
})
export class CursosAdminComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private readonly courses = signal<CourseItem[]>([]);
  private readonly assignments = signal<AssignmentItem[]>([]);
  private readonly year = signal<AcademicYearItem | null>(null);

  protected readonly query = signal('');
  /** Un grado ("2do Primaria"), un nivel ("Primaria") o todo el colegio (vacío). */
  protected readonly grade = signal('');
  protected readonly view = signal('');

  protected readonly plural = plural;

  private readonly rows = computed(() => {
    const teachers = teachersByCourse(this.assignments(), this.year()?.id);
    return this.courses().map((item): Row => ({
      id: item.id,
      name: item.name,
      code: item.code,
      grade: item.grade?.trim() || NO_GRADE,
      teachers: teachers.get(item.id) ?? [],
      when: whenTaught(item.schedule ?? []),
      item,
    })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });

  protected readonly total = computed(() => this.rows().length);
  protected readonly summary = computed(() => {
    const grades = new Set(this.rows().map(row => row.grade)).size;
    return `${plural(this.total(), 'curso', 'cursos')} en ${plural(grades, 'grado', 'grados')}`;
  });

  protected readonly views = computed(() =>
    VIEWS.map(({ id, label, has, alert }) => ({ id, label, alert, count: this.rows().filter(has).length })));

  /** Lo que coincide con la vista y la búsqueda; el índice de grados cuenta sobre esto. */
  private readonly matching = computed(() => {
    const view = VIEWS.find(v => v.id === this.view()) ?? VIEWS[0];
    return this.rows().filter(row =>
      view.has(row) && matchesWords(this.query(), row.name, row.code, row.grade, ...row.teachers.map(t => t.name)));
  });

  /** Los grados del colegio, tengan cursos o no: uno vacío también dice algo. */
  protected readonly index = computed(() => {
    const used = new Set(this.rows().map(row => row.grade));
    const grades = [...new Set([...GRADE_ORDER.filter(grade => gradeLevel(grade) !== 'Inicial'), ...used])].sort(byGrade);
    const count = (grade: string) => this.matching().filter(row => row.grade === grade).length;
    return LEVELS.map(level => {
      const own = grades.filter(grade => grade !== NO_GRADE && gradeLevel(grade) === level).map(grade => ({
        grade, short: grade.replace(` ${level}`, ''), count: count(grade),
      }));
      return { level, grades: own, count: own.reduce((sum, g) => sum + g.count, 0) };
    }).concat(used.has(NO_GRADE) ? [{ level: NO_GRADE, grades: [], count: count(NO_GRADE) }] : [])
      .filter(({ level, grades: own }) => own.length || level === NO_GRADE);
  });
  protected readonly matches = computed(() => this.matching().length);

  protected readonly filtering = computed(() => !!this.query().trim() || !!this.view());
  /** Con un solo grado a la vista, primero va su semana y luego sus cursos. */
  protected readonly oneGrade = computed(() => {
    const grade = this.grade();
    return grade && !LEVELS.includes(grade) ? grade : '';
  });

  protected readonly groups = computed(() => {
    const chosen = this.grade();
    const groups = new Map<string, Row[]>();
    for (const row of this.matching()) {
      if (chosen && row.grade !== chosen && (row.grade === NO_GRADE || gradeLevel(row.grade) !== chosen)) continue;
      groups.set(row.grade, [...(groups.get(row.grade) ?? []), row]);
    }
    return [...groups].sort((a, b) => byGrade(a[0], b[0])).map(([grade, rows]) => {
      const all = this.rows().filter(row => row.grade === grade);
      const minutes = all.reduce((sum, row) => sum + weekMinutes(row.item.schedule ?? []), 0);
      const shown = rows.length < all.length ? `${rows.length} de ${plural(all.length, 'curso', 'cursos')}` : plural(all.length, 'curso', 'cursos');
      return { grade, rows, minutes, facts: shown + (minutes ? `, ${duration(minutes)} de clase a la semana` : '') };
    });
  });

  // ── Horario del grado elegido ───────────────────────────────────────────────

  protected readonly week = computed((): WeekBlock[] => this.rows()
    .filter(row => row.grade === this.oneGrade())
    .flatMap(row => (row.item.schedule ?? []).map(slot => ({
      ...slot,
      title: row.name,
      note: row.teachers.map(teacher => teacher.name).join(', ') || 'Sin profesor',
      color: subjectColor(row.name, row.item.color),
      link: ['/admin/cursos', row.id, 'editar'],
    }))));
  protected readonly unscheduled = computed(() =>
    joinWords(this.rows().filter(row => row.grade === this.oneGrade() && !row.when.length).map(row => row.name)));

  /** Curso que se está eliminando. */
  protected readonly busyId = signal('');
  protected readonly notice = signal<Notice | null>(takeNotice());

  constructor() {
    keepFilters({ buscar: this.query, grado: this.grade, vista: this.view });
  }

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    forkJoin({
      courses: this.admin.getAllCourses(),
      assignments: this.admin.getAllTeacherAssignments(),
      years: this.admin.getAcademicYears().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ courses, assignments, years }) => {
        this.courses.set(courses.data);
        this.assignments.set(assignments.data);
        this.year.set(activeAcademicYear(years));
        this.loading.set(false);
        afterNextRender(() => this.showChosenGrade(), { injector: this.injector });
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Al elegir en el índice, la lista vuelve a su inicio: el grado nuevo no se abre por la mitad. */
  protected choose(grade: string) {
    this.grade.set(grade);
    afterNextRender(() => {
      const list = this.host.querySelector('.list');
      if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: 'start' });
      this.showChosenGrade();
    }, { injector: this.injector });
  }

  /** En pantallas angostas los grados van en una tira: el elegido queda a la vista. */
  private showChosenGrade() {
    const strip = this.host.querySelector<HTMLElement>('.index__grades');
    const chosen = strip?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
  }

  protected clearFilters() {
    this.query.set('');
    this.view.set('');
  }

  protected remove(row: Row) {
    const name = `${row.name}${row.grade === NO_GRADE ? '' : ` de ${row.grade}`}`;
    if (!confirm(`¿Eliminar ${name}? Su profesor y sus estudiantes dejarán de ver el curso.`)) return;
    this.notice.set(null);
    this.busyId.set(row.id);
    this.admin.deleteCourse(row.id).subscribe({
      next: () => {
        this.courses.update(list => list.filter(course => course.id !== row.id));
        this.done(`Se eliminó ${name}.`);
      },
      error: err => this.done(serverMessage(err) || `No se pudo eliminar ${name}. Vuelve a intentarlo.`, true),
    });
  }

  private done(text: string, error = false) {
    this.busyId.set('');
    this.notice.set({ text, error });
  }
}

function byGrade(a: string, b: string): number {
  return Number(a === NO_GRADE) - Number(b === NO_GRADE) || compareGrades(a, b);
}

/** Quién dicta cada curso en el año vigente, con la misma regla que el aviso del dashboard. */
function teachersByCourse(assignments: AssignmentItem[], yearId?: string): Map<string, Teacher[]> {
  const byCourse = new Map<string, Map<string, { name: string; initials: string; sections: string[] }>>();
  for (const { isActive, academicYearId, course, section, teacher } of assignments) {
    const current = !yearId || academicYearId === yearId || section?.academicYearId === yearId;
    if (isActive === false || !current || !course?.id) continue;
    const name = personName(teacher);
    const people = byCourse.get(course.id) ?? new Map();
    const person = people.get(teacher.id) ?? { name: fullName(name) || 'Profesor sin nombre', initials: initials(name), sections: [] };
    person.sections.push(section?.name ?? '');
    byCourse.set(course.id, people.set(teacher.id, person));
  }
  return new Map([...byCourse].map(([id, people]) => {
    const several = new Set([...people.values()].flatMap(person => person.sections)).size > 1;
    return [id, [...people.values()]
      .map(({ sections, ...person }) => ({
        ...person,
        sections: several ? `${sections.length > 1 ? 'Secciones' : 'Sección'} ${joinWords(sections.sort())}` : '',
      }))
      .sort((a, b) => a.sections.localeCompare(b.sections, 'es'))];
  }));
}
