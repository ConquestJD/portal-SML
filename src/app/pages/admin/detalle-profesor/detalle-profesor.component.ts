import { Location } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  AcademicYearItem, AdminService, CourseItem, SectionItem, TeacherItem, activeAcademicYear,
} from '../../../services/admin.service';
import {
  AdminAccountComponent, Load, Notice, PEOPLE_SHARED, compareGrades, fullName, initials, personName, plural, rememberTab,
  serverMessage, takeNotice,
} from '../_shared';

interface CourseRow {
  /** Id de la asignación: lo que se quita. */
  id: string;
  courseId: string;
  name: string;
  grade: string;
  /** "1ro Secundaria A" */
  place: string;
  year: string;
  students: number;
  isActive: boolean;
  schedule: Slot[];
}

interface Slot {
  day: string;
  start: string;
  end: string;
}

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

interface RawCourse {
  id?: string;
  courseId?: string;
  isActive?: boolean;
  course?: { id?: string; name?: string; grade?: string; schedule?: { day?: string; startTime?: string; endTime?: string }[] | null } | null;
  section?: { name?: string; grade?: string; academicYear?: { name?: string }; _count?: { enrollments?: number } } | null;
  academicYear?: { name?: string } | null;
}

@Component({
  selector: 'app-detalle-profesor',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminAccountComponent, ...PEOPLE_SHARED],
  templateUrl: './detalle-profesor.component.html',
  styleUrl: './detalle-profesor.component.css',
})
export class DetalleProfesorComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly admin = inject(AdminService);
  private teacherId = '';

  protected readonly tabs = [{ id: 'ficha', label: 'Ficha' }, { id: 'historial', label: 'Cursos por año' }];
  protected readonly tab = signal('ficha');
  protected readonly teacher = signal<TeacherItem | null>(null);
  protected readonly failed = signal(false);
  protected readonly notice = signal<Notice | null>(takeNotice());
  protected readonly plural = plural;

  private readonly name = computed(() => personName(this.teacher()));
  protected readonly fullName = computed(() => fullName(this.name()));
  protected readonly initials = computed(() => this.teacher() ? initials(this.name()) : '');

  /** Código que puso el colegio. El que crea el sistema (TCH- y la fecha en números) no le dice nada a nadie. */
  protected readonly ownCode = computed(() => {
    const code = this.teacher()?.teacherCode ?? '';
    return /^TCH-\d{10,}$/.test(code) ? '' : code;
  });

  // ── Cursos ──────────────────────────────────────────────────────────────────

  private readonly activeCourses = signal<CourseRow[]>([]);
  protected readonly coursesState = signal<Load>('loading');
  protected readonly courses = computed(() => sortCourses(this.activeCourses()));
  protected readonly currentYear = computed(() => this.activeCourses().find(course => course.year)?.year ?? '');

  /** Sus clases de lunes a viernes, en orden de hora. El sábado u otro día solo aparece si tiene clases. */
  protected readonly week = computed(() => {
    const slots = this.courses().flatMap(course =>
      course.schedule.map(slot => ({ ...slot, course: course.name, place: course.place })));
    if (!slots.length) return [];
    return [...new Set([...WEEKDAYS, ...slots.map(slot => slot.day)])].map(name => ({
      name,
      slots: slots.filter(slot => slot.day === name).sort((a, b) => a.start.localeCompare(b.start))
        .map(({ course, place, start, end }) => ({ course, place, time: start && end ? `${start} a ${end}` : 'Sin hora' })),
    }));
  });

  private readonly pastCourses = signal<CourseRow[]>([]);
  protected readonly historyState = signal<Load>('loading');
  protected readonly history = computed(() => {
    const years = new Map<string, CourseRow[]>();
    for (const course of this.pastCourses()) years.set(course.year, [...(years.get(course.year) ?? []), course]);
    return [...years]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([year, courses]) => ({ year, courses: sortCourses(courses) }));
  });

  ngOnInit() {
    this.teacherId = this.route.snapshot.paramMap.get('id') ?? '';
    this.loadTeacher();
    this.loadCourses();
    const tab = this.route.snapshot.queryParamMap?.get('tab');
    if (tab) this.setTab(tab);
  }

  protected loadTeacher() {
    this.failed.set(false);
    this.admin.getTeacher(this.teacherId).subscribe({
      next: teacher => this.teacher.set(teacher),
      error: () => this.failed.set(true),
    });
  }

  setTab(id: string) {
    const tab = this.tabs.some(t => t.id === id) ? id : 'ficha';
    this.tab.set(tab);
    rememberTab(this.location, tab, 'ficha');
    if (tab === 'historial') this.loadHistory();
  }

  protected loadCourses() {
    this.admin.getTeacherActiveCourses(this.teacherId).subscribe({
      next: data => {
        this.activeCourses.set((data as RawCourse[]).map(toCourse));
        this.coursesState.set('ready');
      },
      error: () => this.coursesState.set('failed'),
    });
  }

  protected loadHistory() {
    this.admin.getTeacherCourseHistory(this.teacherId).subscribe({
      next: data => {
        this.pastCourses.set((data as RawCourse[]).map(toCourse));
        this.historyState.set('ready');
      },
      error: () => this.historyState.set('failed'),
    });
  }

  protected unassign(course: CourseRow) {
    if (!confirm(`¿Quitar ${course.name}, ${course.place}, a ${this.fullName()}? El curso quedará sin este profesor.`)) return;
    this.notice.set(null);
    this.admin.unassignCourseFromTeacher(this.teacherId, course.id).subscribe({
      next: () => this.loadCourses(),
      error: err => this.notice.set({ text: serverMessage(err) || 'No se pudo quitar el curso. Vuelve a intentarlo.', error: true }),
    });
  }

  // ── Asignar un curso ────────────────────────────────────────────────────────

  protected readonly assigning = signal(false);
  protected readonly assignState = signal<Load>('loading');
  protected readonly assignSaving = signal(false);
  protected readonly assignError = signal('');
  private readonly catalog = signal<CourseItem[]>([]);
  private readonly sections = signal<SectionItem[]>([]);
  private readonly year = signal<AcademicYearItem | null>(null);

  private readonly courseId = signal('');
  get selectedCourseId(): string { return this.courseId(); }
  set selectedCourseId(id: string) { this.courseId.set(id); }

  /** Cursos que aún no dicta, agrupados por grado para encontrarlos rápido. */
  private readonly available = computed(() => {
    const assigned = new Set(this.activeCourses().map(course => course.courseId));
    return this.catalog().filter(course => course.id && !assigned.has(course.id));
  });
  protected readonly courseGroups = computed(() => {
    const grades = new Map<string, CourseItem[]>();
    for (const course of this.available()) {
      const grade = course.grade || 'Sin grado';
      grades.set(grade, [...(grades.get(grade) ?? []), course]);
    }
    return [...grades]
      .sort((a, b) => compareGrades(a[0], b[0]))
      .map(([grade, courses]) => ({ grade, courses: courses.sort((a, b) => a.name.localeCompare(b.name, 'es')) }));
  });
  private readonly selectedCourse = computed(() => this.available().find(course => course.id === this.courseId()) ?? null);

  /** Secciones del grado del curso elegido en el año vigente. */
  protected readonly courseSections = computed(() => {
    const grade = (this.selectedCourse()?.grade ?? '').trim().toLowerCase();
    if (!grade) return [];
    return this.sections().filter(section =>
      (section.grade ?? '').trim().toLowerCase() === grade && section.academicYear?.id === this.year()?.id);
  });

  private readonly sectionId = signal('');
  set selectedSectionId(id: string) { this.sectionId.set(id); }
  /** La sección elegida o, si el grado tiene una sola, esa. Vacía cuando hay que elegir. */
  get selectedSectionId(): string {
    const options = this.courseSections();
    if (options.some(section => section.id === this.sectionId())) return this.sectionId();
    return options.length === 1 ? options[0].id : '';
  }

  openAssignCourseModal() {
    this.courseId.set('');
    this.sectionId.set('');
    this.assignError.set('');
    this.assignSaving.set(false);
    this.assignState.set('loading');
    this.assigning.set(true);
    forkJoin({
      courses: this.admin.getAllCourses(),
      sections: this.admin.getSections(),
      years: this.admin.getAcademicYears(),
    }).subscribe({
      next: ({ courses, sections, years }) => {
        this.catalog.set(courses.data);
        this.sections.set(sections.data);
        this.year.set(activeAcademicYear(years) ?? null);
        this.assignState.set('ready');
      },
      error: () => this.assignState.set('failed'),
    });
  }

  assignCourse() {
    const year = this.year();
    if (this.assignSaving() || !year) return;
    if (!this.selectedCourse()) return this.assignError.set('Elige un curso.');
    const sectionId = this.selectedSectionId;
    if (!sectionId) {
      return this.assignError.set(this.courseSections().length
        ? 'Este grado tiene varias secciones. Elige una.'
        : 'El grado de este curso no tiene secciones en el año lectivo vigente.');
    }
    this.assignSaving.set(true);
    this.assignError.set('');
    this.admin.assignCourseToTeacher(this.teacherId, {
      courseId: this.courseId(), sectionId, academicYearId: year.id,
    }).subscribe({
      next: () => {
        this.assignSaving.set(false);
        this.assigning.set(false);
        this.loadCourses();
      },
      error: err => {
        this.assignSaving.set(false);
        this.assignError.set(serverMessage(err) || 'No se pudo asignar el curso. Vuelve a intentarlo.');
      },
    });
  }

  protected readonly noYear = computed(() => this.assignState() === 'ready' && !this.year());
}

function toCourse(raw: RawCourse): CourseRow {
  const { course, section } = raw;
  const grade = section?.grade ?? course?.grade ?? '';
  return {
    id: raw.id ?? '',
    courseId: course?.id ?? raw.courseId ?? '',
    name: course?.name ?? 'Curso',
    grade,
    place: [grade, section?.name].filter(Boolean).join(' '),
    year: raw.academicYear?.name ?? section?.academicYear?.name ?? '',
    students: section?._count?.enrollments ?? 0,
    isActive: raw.isActive !== false,
    schedule: (course?.schedule ?? []).map(({ day = '', startTime = '', endTime = '' }) => ({ day, start: startTime, end: endTime })),
  };
}

function sortCourses(courses: CourseRow[]): CourseRow[] {
  return [...courses].sort((a, b) =>
    compareGrades(a.grade, b.grade) || a.place.localeCompare(b.place, 'es') || a.name.localeCompare(b.name, 'es'));
}
