import { Location, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, throwError, Observable } from 'rxjs';
import { switchMap, catchError, map } from 'rxjs/operators';
import {
  AdminService,
  AcademicYearItem,
  AssignmentItem,
  CourseItem,
  ScheduleSlot,
  SectionItem,
  TeacherItem,
  activeAcademicYear,
} from '../../../services/admin.service';
import {
  AdminCourseCoverComponent, AdminWeekComponent, Load, PEOPLE_SHARED, SCHOOL_DAYS, WeekBlock, byLastName, fullName, goBackTo,
  hoursLabel, initials, joinWords, leaveNotice, listGrades, matchesWords, personName, plural, slotsOverlap, sortSlots,
  toMinutes, whenTaught,
} from '../_shared';
import { PredefinedSubject, buildCourseCode, subjectCoverUrl } from '../../../shared/data/predefined-subjects';
import { SubjectCatalogService } from '../../../shared/data/subject-catalog.service';
import { GRADE_ORDER, gradeLevel } from '../../../shared/utils/grade-progression';

interface TeacherOption {
  id: string;
  name: string;
  initials: string;
  /** "Dicta 3 cursos: 2do y 3ro Primaria" */
  load: string;
  /** Una clase suya que coincide con el horario de este curso. */
  clash: string;
}

interface TeacherClass extends ScheduleSlot {
  courseId: string;
  title: string;
  grade: string;
}

const LIST = '/admin/cursos';
const DEFAULT_START = '09:00';
const DEFAULT_MINUTES = 120;

@Component({
  selector: 'app-crear-curso',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, AdminCourseCoverComponent, AdminWeekComponent, ...PEOPLE_SHARED],
  templateUrl: './crear-curso.component.html',
  styleUrl: './crear-curso.component.css'
})
export class CrearCursoComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly adminService = inject(AdminService);
  private readonly subjectCatalog = inject(SubjectCatalogService);

  isEditMode = signal(false);
  courseId = signal('');
  /** Carga del curso que se edita. Sin sus datos no se deja guardar. */
  protected readonly courseState = signal<Load>('ready');
  isLoading = signal(false);
  error = signal('');
  scheduleError = signal('');

  teachers = signal<TeacherItem[]>([]);
  protected readonly teachersState = signal<Load>('loading');
  existingCourses = signal<CourseItem[]>([]);

  protected readonly pageTitle = computed(() => this.isEditMode() ? 'Editar curso' : 'Nuevo curso');
  /** Curso guardado: el título no cambia mientras se edita. */
  protected readonly savedName = signal('');

  academicYears = signal<AcademicYearItem[]>([]);
  protected readonly weekDays = SCHOOL_DAYS;
  protected readonly plural = plural;
  protected readonly hoursLabel = hoursLabel;

  formData = signal({
    subjectId: '',
    name: '',
    code: '',
    level: '',
    grade: '',
    academicYearId: '',
    color: '#003366',
    schedule: [] as ScheduleSlot[],
    teacherId: '',
    sectionId: '',
  });

  /** Asignaciones activas del curso que se edita, primero las del año vigente. */
  private readonly courseAssignments = signal<AssignmentItem[]>([]);
  private readonly sections = signal<SectionItem[]>([]);

  /** Secciones del grado elegido en el año lectivo del formulario. */
  gradeSections = computed(() => {
    const { grade, academicYearId } = this.formData();
    return this.sectionsFor(this.sections(), grade, academicYearId);
  });

  /** La sección elegida o, si el grado tiene una sola, esa. Vacía cuando hay que elegir. */
  selectedSectionId = computed(() => {
    const options = this.gradeSections();
    const chosen = this.formData().sectionId;
    if (options.some(s => s.id === chosen)) return chosen;
    return options.length === 1 ? options[0].id : '';
  });

  // ── Grado y materia ─────────────────────────────────────────────────────────

  /** Los grados a la vista de una vez: elegir uno ya dice de qué nivel es. */
  protected readonly gradeRows = computed(() => {
    const current = this.formData().grade;
    const grades = GRADE_ORDER.filter(grade => gradeLevel(grade) !== 'Inicial' || grade === current);
    return ['Inicial', 'Primaria', 'Secundaria']
      .map(level => ({ level, grades: grades.filter(grade => gradeLevel(grade) === level).map(grade => ({ grade, short: grade.replace(` ${level}`, '') })) }))
      .filter(row => row.grades.length);
  });

  protected readonly subjects = computed(() => this.subjectCatalog.forLevel(this.formData().level).map(subject => ({
    subject, photo: subjectCoverUrl(subject), taken: this.isSubjectTaken(subject),
  })).sort((a, b) => Number(a.taken) - Number(b.taken)));

  selectedSubject = computed((): PredefinedSubject | undefined => {
    const id = this.formData().subjectId;
    if (id) return this.subjectCatalog.findById(id);
    return this.subjectCatalog.findByName(this.formData().name);
  });
  protected readonly photo = computed(() => {
    const subject = this.selectedSubject();
    return subject ? subjectCoverUrl(subject) : '';
  });

  /** Al editar, el grado y la materia casi nunca cambian: se abren solo si se pide. */
  protected readonly changingSubject = signal(false);

  takenSubjectNames = computed(() => {
    const grade = this.formData().grade;
    if (!grade) return new Set<string>();
    const currentId = this.courseId();
    const names = new Set<string>();
    for (const c of this.existingCourses()) {
      if (c.grade !== grade) continue;
      if (currentId && c.id === currentId) continue;
      names.add((c.name ?? '').trim().toLowerCase());
    }
    return names;
  });

  // ── Profesor ────────────────────────────────────────────────────────────────

  protected readonly teacherQuery = signal('');
  /** Al editar se ve quién lo dicta; la lista se abre para cambiarlo. */
  protected readonly changingTeacher = signal(false);

  private readonly teacherOptions = computed((): TeacherOption[] => {
    const own = this.formData().schedule;
    return this.teachers()
      .map(teacher => ({ teacher, name: personName(teacher), classes: this.classesOf(teacher) }))
      .sort((a, b) => byLastName(a.name, b.name))
      .map(({ teacher, name, classes }) => {
        const courses = new Map(this.assignmentsOf(teacher).map(a => [`${a.course?.name}|${a.course?.grade}`, a.course?.grade ?? '']));
        const clash = classes.find(taught => own.some(slot => slotsOverlap(slot, taught)));
        return {
          id: teacher.id,
          name: fullName(name) || 'Profesor sin nombre',
          initials: initials(name),
          load: courses.size ? `Dicta ${plural(courses.size, 'curso', 'cursos')}: ${listGrades(courses.values())}` : 'Todavía no dicta cursos',
          clash: clash ? describeClass(clash) : '',
        };
      });
  });
  protected readonly teacher = computed(() => this.teacherOptions().find(option => option.id === this.formData().teacherId));
  protected readonly teachersShown = computed(() =>
    this.teacherOptions().filter(option => matchesWords(this.teacherQuery(), option.name)));

  private classesOf(teacher: TeacherItem | undefined): TeacherClass[] {
    return this.assignmentsOf(teacher).flatMap(({ course }) => course?.id === this.courseId() ? [] :
      (course?.schedule ?? []).map(slot => ({ ...slot, courseId: course?.id ?? '', title: course?.name ?? 'Curso', grade: course?.grade ?? '' })));
  }

  /** Lo que dicta en el año del formulario: los cursos de años cerrados no le ocupan la semana. */
  private assignmentsOf(teacher: TeacherItem | undefined) {
    const year = this.formData().academicYearId;
    return (teacher?.assignments ?? []).filter(({ academicYearId, section }) => {
      const own = academicYearId ?? section?.academicYearId;
      return !year || !own || own === year;
    });
  }

  // ── Horario ─────────────────────────────────────────────────────────────────

  /** La clase que se está por agregar. Puede repetirse en varios días a la vez. */
  protected readonly draft = signal({ days: [] as string[], startTime: DEFAULT_START, endTime: addMinutes(DEFAULT_START, DEFAULT_MINUTES) });
  protected readonly slots = computed(() => sortSlots(this.formData().schedule));

  occupiedCourses = computed(() => {
    const grade = this.formData().grade;
    const currentId = this.courseId();
    if (!grade) return [] as CourseItem[];
    return this.existingCourses().filter(c => {
      if (c.grade !== grade) return false;
      if (currentId && c.id === currentId) return false;
      return (c.schedule ?? []).length > 0;
    });
  });

  /** Clases del profesor elegido en otros grados. Las de este grado ya se ven como horas tomadas. */
  private readonly teacherElsewhere = computed(() => {
    const { teacherId, grade } = this.formData();
    const seen = new Set<string>();
    return this.classesOf(this.teachers().find(t => t.id === teacherId)).filter(taught => {
      const key = `${taught.courseId} ${taught.day} ${taught.startTime}`;
      return taught.grade !== grade && !seen.has(key) && !!seen.add(key);
    });
  });

  /** La semana del grado, con este curso y las horas en que el profesor ya está en otra aula. */
  protected readonly week = computed((): WeekBlock[] => {
    const { schedule, name } = this.formData();
    const { days, startTime, endTime } = this.draft();
    const title = name || 'Este curso';
    const busy = this.occupiedCourses().flatMap(course =>
      (course.schedule ?? []).map((slot): WeekBlock => ({ ...slot, title: course.name, tone: 'busy' })));
    const elsewhere = this.teacherElsewhere();
    const own = schedule.map((slot): WeekBlock => {
      const clash = elsewhere.find(taught => slotsOverlap(slot, taught));
      return { ...slot, title, note: clash && `También en ${clash.grade}`, tone: clash ? 'clash' : 'own' };
    });
    const next = startTime && startTime < endTime ? days.map((day): WeekBlock => {
      const slot = { day, startTime, endTime };
      return { ...slot, title, tone: [...schedule, ...busy, ...elsewhere].some(other => slotsOverlap(slot, other)) ? 'clash' : 'draft' };
    }) : [];
    // Dónde está el profesor solo importa en las horas que el grado tiene libres.
    const away = elsewhere.filter((taught, i) =>
      ![...busy, ...own, ...next, ...elsewhere.slice(0, i)].some(other => slotsOverlap(taught, other)))
      .map(({ title: other, grade, day, startTime: from, endTime: to }): WeekBlock =>
        ({ day, startTime: from, endTime: to, title: other, note: grade, tone: 'away' }));
    return [...busy, ...away, ...own, ...next];
  });
  protected readonly shows = computed(() => {
    const tones = new Set(this.week().map(block => block.tone));
    return { own: tones.has('own'), busy: tones.has('busy'), away: tones.has('away') };
  });

  /** No impide guardar: el colegio decide, pero lo ve antes. */
  protected readonly teacherClash = computed(() => {
    const clash = this.teacherElsewhere().find(taught => this.formData().schedule.some(slot => slotsOverlap(slot, taught)));
    return clash ? describeClass(clash) : '';
  });

  // ── Resumen y lo que falta ──────────────────────────────────────────────────

  protected readonly when = computed(() => whenTaught(this.formData().schedule));
  protected readonly missing = computed(() => {
    const d = this.formData();
    return joinWords([
      !d.grade ? 'grado' : '',
      !d.name ? 'materia' : '',
      this.gradeSections().length > 1 && !this.selectedSectionId() ? 'sección' : '',
      !d.teacherId ? 'profesor' : '',
    ].filter(Boolean));
  });

  ngOnInit() {
    this.subjectCatalog.load().subscribe();
    this.loadTeachers();

    this.loadExistingCourses();

    this.adminService.getSections().subscribe({
      next: ({ data }) => this.sections.set(data ?? []),
      error: () => this.sections.set([]),
    });

    this.adminService.getAcademicYears().subscribe({
      next: (years) => {
        this.academicYears.set(years);
        const active = activeAcademicYear(years);
        if (active && !this.formData().academicYearId) {
          this.formData.update(d => ({ ...d, academicYearId: active.id }));
        }
      }
    });

    this.route.params.subscribe(params => {
      if (params['id']) {
        this.isEditMode.set(true);
        this.courseId.set(params['id']);
        this.loadCourse(params['id']);
      }
    });

    // «Agregar» desde un grado de la lista ya trae el grado elegido.
    const grade = this.route.snapshot?.queryParamMap?.get('grado') ?? '';
    if (!this.isEditMode() && GRADE_ORDER.some(known => known === grade)) this.selectGrade(grade);
  }

  protected loadTeachers() {
    this.teachersState.set('loading');
    this.adminService.getAllTeachers().subscribe({
      next: ({ data }) => {
        this.teachers.set(data);
        this.teachersState.set('ready');
      },
      error: () => this.teachersState.set('failed'),
    });
  }

  isSubjectTaken(subject: PredefinedSubject): boolean {
    return this.takenSubjectNames().has(subject.name.toLowerCase());
  }

  selectGrade(grade: string) {
    const level = gradeLevel(grade).toLowerCase();
    this.formData.update(d => {
      // Una materia puede no existir en el otro nivel; al editar se conserva la que ya tiene.
      const keep = this.isEditMode() || level === d.level;
      return { ...d, level, grade, ...(keep ? {} : { subjectId: '', name: '', code: '' }) };
    });
    if (!this.isEditMode() && this.takenSubjectNames().has(this.formData().name.toLowerCase())) {
      this.formData.update(d => ({ ...d, subjectId: '', name: '', code: '' }));
    }
    this.refreshCode();
    this.loadExistingCourses(grade);
  }

  /** Cada sección tiene su propio docente: al cambiar de sección se muestra el que le toca. */
  selectSection(sectionId: string) {
    const assigned = this.assignmentIn(sectionId)?.teacher?.id;
    this.formData.update(d => ({
      ...d,
      sectionId,
      teacherId: this.isEditMode() ? assigned ?? '' : d.teacherId,
    }));
  }

  private assignmentIn(sectionId: string): AssignmentItem | undefined {
    return this.courseAssignments().find(a => a.section?.id === sectionId);
  }

  private sectionsFor(all: SectionItem[], grade: string, academicYearId: string): SectionItem[] {
    const wanted = grade.trim().toLowerCase();
    if (!wanted) return [];
    return all.filter(s =>
      (s.grade ?? '').trim().toLowerCase() === wanted && s.academicYear?.id === academicYearId
    );
  }

  selectSubject(subject: PredefinedSubject) {
    if (!this.isEditMode() && this.isSubjectTaken(subject)) return;
    this.formData.update(d => ({
      ...d,
      subjectId: subject.id,
      name: subject.name,
      color: subject.color,
    }));
    this.refreshCode();
  }

  private refreshCode() {
    if (this.isEditMode()) return;
    const d = this.formData();
    const subject = this.subjectCatalog.findById(d.subjectId);
    if (!subject || !d.grade) return;
    this.formData.update(f => ({ ...f, code: buildCourseCode(subject.codePrefix, d.grade) }));
  }

  private mapLevelToApi(levelKey: string): string {
    const m: Record<string, string> = { inicial: 'Inicial', primaria: 'Primaria', secundaria: 'Secundaria' };
    return m[levelKey] ?? levelKey;
  }

  loadCourse(id: string) {
    this.courseState.set('loading');
    forkJoin({
      course: this.adminService.getCourse(id),
      assignments: this.adminService.getAllTeacherAssignments(),
      years: this.adminService.getAcademicYears(),
    }).subscribe({
      next: ({ course, assignments, years }) => {
        const currentYearId = activeAcademicYear(years)?.id;
        const isPast = (x: AssignmentItem) => (x.section?.academicYearId === currentYearId ? 0 : 1);
        const own = assignments.data
          .filter((x: AssignmentItem) => x.course?.id === id && x.isActive !== false)
          .sort((x, y) => isPast(x) - isPast(y));
        this.courseAssignments.set(own);
        const a = own[0];

        const rawLevel = (course.level ?? '').toLowerCase();
        const lvl = rawLevel.includes('secund')
          ? 'secundaria'
          : rawLevel.includes('prim')
            ? 'primaria'
            : rawLevel.includes('inic')
              ? 'primaria'
              : '';

        const subject = this.subjectCatalog.findByName(course.name);

        this.formData.update(fd => ({
          ...fd,
          subjectId: subject?.id ?? '',
          name: course.name,
          code: course.code,
          level: lvl || fd.level,
          grade: course.grade ?? '',
          schedule: course.schedule ?? [],
          color: course.color ?? subject?.color ?? '#003366',
          academicYearId: currentYearId ?? fd.academicYearId,
          teacherId: a?.teacher?.id ?? '',
          sectionId: a?.section?.id ?? '',
        }));
        this.savedName.set([course.name, course.grade].filter(Boolean).join(', '));
        this.changingTeacher.set(!a?.teacher?.id);
        this.courseState.set('ready');
      },
      error: () => this.courseState.set('failed'),
    });
  }

  protected toggleDay(day: string) {
    this.scheduleError.set('');
    this.draft.update(d => ({ ...d, days: d.days.includes(day) ? d.days.filter(x => x !== day) : [...d.days, day] }));
  }

  /** Al mover el inicio, la clase conserva su duración. */
  protected setStart(startTime: string) {
    this.scheduleError.set('');
    this.draft.update(d => {
      const length = toMinutes(d.endTime) - toMinutes(d.startTime);
      return { ...d, startTime, endTime: startTime ? addMinutes(startTime, length > 0 ? length : DEFAULT_MINUTES) : d.endTime };
    });
  }

  protected setEnd(endTime: string) {
    this.scheduleError.set('');
    this.draft.update(d => ({ ...d, endTime }));
  }

  /** Agrega la clase en cada día elegido. Si uno se cruza, no agrega ninguno y dice con qué. */
  addScheduleBlock(): boolean {
    const { days, startTime, endTime } = this.draft();
    const slots = sortSlots(days.map(day => ({ day, startTime, endTime })));
    const problem = this.draftProblem(slots);
    this.scheduleError.set(problem);
    if (problem) return false;
    this.formData.update(f => ({ ...f, schedule: [...f.schedule, ...slots] }));
    this.draft.update(d => ({ ...d, days: [] }));
    return true;
  }

  private draftProblem(slots: ScheduleSlot[]): string {
    const { startTime, endTime } = this.draft();
    if (!slots.length) return 'Elige al menos un día.';
    if (!startTime || !endTime) return 'Completa la hora de inicio y la de fin.';
    if (startTime >= endTime) return 'La clase debe terminar después de empezar.';
    for (const slot of slots) {
      const own = this.formData().schedule.find(other => slotsOverlap(slot, other));
      if (own) return `Este curso ya tiene clase el ${own.day.toLowerCase()} de ${hoursLabel(own)}.`;
      const busy = this.findOccupiedOverlap(slot);
      if (busy) return `El ${slot.day.toLowerCase()} se cruza con ${busy.course.name}, de ${hoursLabel(busy.block)}.`;
    }
    return '';
  }

  removeScheduleBlock(block: ScheduleSlot) {
    this.scheduleError.set('');
    this.formData.update(f => ({
      ...f,
      schedule: f.schedule.filter(s => !(s.day === block.day && s.startTime === block.startTime && s.endTime === block.endTime))
    }));
  }

  private loadExistingCourses(grade?: string) {
    this.adminService.getAllCourses(grade ? { grade } : {}).subscribe({
      next: ({ data }) => {
        if (!grade) {
          this.existingCourses.set(data);
          return;
        }
        const byId = new Map(this.existingCourses().map(c => [c.id, c]));
        for (const course of data) byId.set(course.id, course);
        this.existingCourses.set([...byId.values()]);
      },
      error: () => {
        if (!grade) this.existingCourses.set([]);
      }
    });
  }

  private findOccupiedOverlap(slot: ScheduleSlot): { course: CourseItem; block: ScheduleSlot } | null {
    for (const course of this.occupiedCourses()) {
      for (const block of course.schedule ?? []) {
        if (slotsOverlap(slot, block)) return { course, block };
      }
    }
    return null;
  }

  protected goBack() {
    goBackTo(this.router, this.location, LIST);
  }

  onSubmit() {
    if (this.isLoading() || this.courseState() !== 'ready') return;
    this.error.set('');
    // Días marcados que no se llegaron a agregar: se agregan ahora, para no perderlos sin aviso.
    if (this.draft().days.length && !this.addScheduleBlock()) {
      this.error.set(`Revisa el horario. ${this.scheduleError()}`);
      return;
    }
    this.isLoading.set(true);
    const d = this.formData();

    if (!d.level || !d.grade) {
      this.error.set('Elige el grado.');
      this.isLoading.set(false);
      return;
    }

    if (!d.name || !d.code) {
      this.error.set('Elige la materia.');
      this.isLoading.set(false);
      return;
    }

    if (!d.teacherId) {
      this.error.set('Elige el profesor.');
      this.isLoading.set(false);
      return;
    }

    if (!d.academicYearId) {
      this.error.set('No hay un año académico vigente. Créalo antes de guardar cursos.');
      this.isLoading.set(false);
      return;
    }

    if (this.gradeSections().length > 1 && !this.selectedSectionId()) {
      this.error.set('Este grado tiene varias secciones. Elige a cuál corresponde.');
      this.isLoading.set(false);
      return;
    }

    const clash = d.schedule
      .map(slot => this.findOccupiedOverlap(slot))
      .find((hit): hit is { course: CourseItem; block: ScheduleSlot } => hit != null);
    if (clash) {
      this.error.set(
        `El horario se cruza con ${clash.course.name}, el ${clash.block.day.toLowerCase()} de ${hoursLabel(clash.block)}. Elige otra hora.`
      );
      this.isLoading.set(false);
      return;
    }

    const dto = {
      name: d.name,
      code: d.code,
      grade: d.grade,
      level: this.mapLevelToApi(d.level),
      schedule: d.schedule,
      color: d.color
    };

    const base$ = this.isEditMode()
      ? this.adminService.updateCourse(this.courseId(), dto)
      : this.adminService.createCourse(dto);

    const wasCreate = !this.isEditMode();

    // La sección se resuelve antes de guardar: si no se puede, no queda un curso a medias.
    this.resolveSectionId().pipe(
      switchMap(sectionId =>
        base$.pipe(
          switchMap(course =>
            this.syncTeacherAssignment(course.id, sectionId).pipe(
              map(result => ({ course, result }))
            )
          )
        )
      ),
      catchError(err => {
        this.error.set(this.extractApiMessage(err) || 'No se pudo guardar el curso. Vuelve a intentarlo.');
        this.isLoading.set(false);
        throw err;
      })
    ).subscribe({
      next: ({ course, result }) => {
        this.isLoading.set(false);

        if (result.ok === false) {
          this.error.set(result.message);
          if (wasCreate) {
            this.isEditMode.set(true);
            this.courseId.set(course.id);
          }
          return;
        }

        leaveNotice({ text: wasCreate ? `Se creó ${d.name} de ${d.grade}.` : `Se guardaron los cambios de ${d.name}, ${d.grade}.` });
        this.goBack();
      },
      error: () => {},
    });
  }

  /**
   * Deja al docente elegido a cargo del curso en esa sección.
   * Si ya lo está no toca nada: volver a asignarlo movería el curso de sección
   * y dejaría sus tareas y notas en una asignación inactiva.
   */
  private syncTeacherAssignment(
    courseId: string,
    sectionId: string
  ): Observable<{ ok: true } | { ok: false; message: string }> {
    const { teacherId, academicYearId } = this.formData();
    const current = this.assignmentIn(sectionId);
    if (current?.teacher?.id === teacherId) return of({ ok: true } as const);

    // Sin docente previo en esta sección, solo se retira la asignación con la que se abrió el
    // formulario si el curso cambió de grado. Las de secciones hermanas y las de años
    // anteriores se respetan: guardan las tareas y notas de otros alumnos.
    const opened = this.courseAssignments()[0];
    const changedGrade =
      opened?.section?.academicYearId === academicYearId &&
      !this.gradeSections().some(s => s.id === opened.section.id);
    const previous = current ?? (changedGrade ? opened : undefined);

    const alreadyThere = this.courseAssignments().some(
      a => a.section?.id === sectionId && a.teacher?.id === teacherId
    );
    const assign$: Observable<unknown> = alreadyThere
      ? of(null)
      : this.adminService.assignCourseToTeacher(teacherId, { courseId, academicYearId, sectionId });

    return assign$.pipe(
      map(() => ({ ok: true } as const)),
      catchError(err => {
        const apiMsg = this.extractApiMessage(err);
        const message = apiMsg
          ? `El curso se guardó, pero no se pudo registrar al profesor: ${apiMsg}.`
          : 'El curso se guardó, pero no se pudo registrar al profesor. Reintenta o gestiónalo desde "Asignación docente".';
        return of({ ok: false, message } as const);
      }),
      switchMap(result => {
        if (!result.ok || !previous?.teacher?.id) return of(result);
        return this.adminService.unassignCourseFromTeacher(previous.teacher.id, previous.id).pipe(
          map(() => result),
          catchError(() => {
            // El nuevo ya quedó asignado: si se vuelve a guardar, solo falta retirar al anterior.
            const assigned = { ...previous, id: '', teacher: { id: teacherId } } as AssignmentItem;
            assigned.section = { ...previous.section, id: sectionId };
            this.courseAssignments.update(list => [...list, assigned]);
            return of({
              ok: false,
              message: 'Se asignó al nuevo profesor, pero no se pudo retirar al anterior. Vuelve a guardar para reintentarlo.',
            } as const);
          }),
        );
      })
    );
  }

  /** Sección donde se dicta el curso. Si el grado aún no tiene ninguna, crea la "A", como al matricular. */
  private resolveSectionId(): Observable<string> {
    const selected = this.selectedSectionId();
    if (selected) return of(selected);

    const { grade, level, academicYearId } = this.formData();
    return this.adminService.getSections({ academicYearId }).pipe(
      switchMap(({ data }) => {
        this.sections.set(data ?? []);
        const found = this.selectedSectionId();
        if (found) return of(found);
        if (this.gradeSections().length > 1) {
          return throwError(() => new Error('Este grado tiene varias secciones. Elige a cuál corresponde.'));
        }
        return this.adminService
          .createSection({ name: 'A', grade, level: this.mapLevelToApi(level), academicYearId, capacity: 30 })
          .pipe(map(section => section.id));
      })
    );
  }

  private extractApiMessage(err: any): string {
    const raw = err?.error?.error?.message ?? err?.error?.message ?? err?.message;
    if (Array.isArray(raw)) return raw.join(', ');
    return typeof raw === 'string' ? raw : '';
  }

  update(field: string, value: unknown) {
    this.formData.update(fd => ({ ...fd, [field]: value } as typeof fd));
  }
}

/** "Comunicación en 5to Primaria, el lunes de 08:00 a 09:30" */
function describeClass(taught: TeacherClass): string {
  return `${taught.title}${taught.grade ? ` en ${taught.grade}` : ''}, el ${taught.day.toLowerCase()} de ${hoursLabel(taught)}`;
}

function addMinutes(time: string, minutes: number): string {
  const total = Math.min(toMinutes(time) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
