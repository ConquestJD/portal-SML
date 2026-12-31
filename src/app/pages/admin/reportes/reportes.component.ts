import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, afterRenderEffect, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subject, catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';
import {
  AcademicPeriod, AcademicYearItem, AdminService, AssignmentItem, ReportResult, TeacherItem, activeAcademicYear,
} from '../../../services/admin.service';
import {
  IconName, Load, PEOPLE_SHARED, ShareRow, compareGrades, duration, feesByMonth, formatMoney, fullName, joinWords,
  keepFilters, limaToday, longDate, plain, plural,
} from '../_shared';
import {
  Account, FeeState, PASSING, Pupil, attendanceRows, byGrade, feeAccounts, gradeSheets, inGrade, missingData, monthsText,
  mostAbsent, notEnrolled, onlyGrade, periodsWithScores, pupilsOf, sectionCounts, teacherLoads,
} from './reportes.data';
import { CsvCell, downloadCsv } from './csv';

type Kind = 'payments' | 'attendance' | 'grades' | 'students' | 'teachers';

interface View {
  id: string;
  label: string;
  /** Título de la hoja: así se imprime y así se llama el archivo. */
  title: string;
}

interface KindInfo {
  id: Kind;
  label: string;
  icon: IconName;
  views: View[];
}

/** Cada reporte responde una pregunta del colegio; cada vista, una forma de usarla. */
const KINDS: KindInfo[] = [
  { id: 'payments', label: 'Pensiones', icon: 'money', views: [
    { id: '', label: 'Quienes deben', title: 'Pensiones en retraso' },
    { id: 'alumnos', label: 'Control por alumno', title: 'Control de pensiones' },
    { id: 'meses', label: 'Cobro por mes', title: 'Cobro de pensiones por mes' },
  ] },
  { id: 'attendance', label: 'Asistencia', icon: 'clock', views: [
    { id: '', label: 'Quienes más faltan', title: 'Alumnos con más faltas' },
    { id: 'grados', label: 'Lista por grado', title: 'Asistencia por grado' },
  ] },
  { id: 'grades', label: 'Notas', icon: 'book', views: [
    { id: '', label: 'Con cursos desaprobados', title: 'Alumnos con cursos desaprobados' },
    { id: 'consolidado', label: 'Consolidado por grado', title: 'Consolidado de notas' },
  ] },
  { id: 'students', label: 'Matrícula', icon: 'users', views: [
    { id: '', label: 'Nómina por grado', title: 'Nómina de alumnos' },
    { id: 'cuadro', label: 'Cuadro de matrícula', title: 'Cuadro de matrícula' },
    { id: 'faltan', label: 'Datos por completar', title: 'Datos por completar' },
  ] },
  { id: 'teachers', label: 'Profesores', icon: 'briefcase', views: [
    { id: '', label: 'Carga de clases', title: 'Carga de los profesores' },
  ] },
];

/** Enlaces de antes: «Matrículas» era un reporte aparte. */
const OLD_KINDS: Record<string, [Kind, string]> = { enrollments: ['students', 'cuadro'] };

interface Data {
  kind: Kind;
  pupils: Pupil[];
  report: ReportResult | null;
  assignments: AssignmentItem[];
  teachers: TeacherItem[];
}

interface Range {
  id: string;
  label: string;
  from: string;
  to: string;
}

type Tone = 'good' | 'mid' | 'soft' | 'late';

interface Band {
  before?: string;
  figure: string;
  text: string;
  parts: { tone: Tone; value: number; label: string }[];
}

interface Table {
  columns: string[];
  rows: CsvCell[][];
}

const FEE_LABEL: Record<FeeState, string> = { paid: 'Pagado', late: 'Debe', due: 'Por vencer', waived: 'No se cobra' };

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, RouterLink, ...PEOPLE_SHARED],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.css',
})
export class ReportesComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  protected readonly kinds = KINDS;
  protected readonly plural = plural;
  protected readonly money = formatMoney;
  protected readonly fullName = fullName;
  protected readonly monthsText = monthsText;
  protected readonly missingData = missingData;
  protected readonly longDate = longDate;
  protected readonly duration = duration;
  protected readonly feeLabel = FEE_LABEL;
  protected readonly passing = PASSING;

  // ── Lo que se pide ver ──────────────────────────────────────────────────────
  private readonly tab = signal('');
  private readonly viewId = signal('');
  protected readonly grade = signal('');
  private readonly periodName = signal('');
  protected readonly rangeId = signal('');
  private readonly yearName = signal('');

  protected readonly kind = computed(() => KINDS.find(kind => kind.id === this.tab()) ?? KINDS[0]);
  protected readonly view = computed(() => this.kind().views.find(view => view.id === this.viewId()) ?? this.kind().views[0]);
  /** Reporte y vista en una palabra, para elegir la tabla que toca. */
  protected readonly shown = computed(() => `${this.kind().id}${this.view().id && `-${this.view().id}`}`);

  protected readonly years = signal<AcademicYearItem[]>([]);
  protected readonly year = computed(() => this.years().find(y => y.name === this.yearName()) ?? activeAcademicYear(this.years()));

  // ── Carga ───────────────────────────────────────────────────────────────────
  protected readonly state = signal<Load>('loading');
  private readonly data = signal<Data | null>(null);
  private readonly periods = signal<AcademicPeriod[]>([]);
  private readonly wanted = new Subject<void>();
  private readonly loaded = new Map<string, Observable<unknown>>();

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    keepFilters({
      tab: this.tab, vista: this.viewId, grado: this.grade, periodo: this.periodName, fechas: this.rangeId, anio: this.yearName,
    });
    const old = OLD_KINDS[params.get('tab') ?? ''];
    if (old) {
      this.tab.set(old[0]);
      this.viewId.set(old[1]);
    }

    this.wanted.pipe(
      switchMap(() => this.request().pipe(catchError(() => {
        this.loaded.clear();
        return of(null);
      }))),
      takeUntilDestroyed(),
    ).subscribe(data => {
      this.data.set(data);
      this.state.set(data ? 'ready' : 'failed');
    });

    // Cambiar de vista o de grado no vuelve a pedir nada: ya está todo aquí.
    effect(() => {
      this.kind();
      this.range();
      if (this.year()) this.load();
    });

    // En el celular las pestañas van en una tira: la elegida queda a la vista.
    afterRenderEffect(() => {
      this.kind();
      const strip = this.host.querySelector<HTMLElement>('.views--folders');
      const chosen = strip?.querySelector<HTMLElement>('[aria-pressed=true]');
      if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
    });
  }

  ngOnInit() {
    this.loadYears();
  }

  private loadYears() {
    this.state.set('loading');
    this.admin.getAcademicYears().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: years => {
        this.years.set(years ?? []);
        if (!this.year()) this.state.set('ready');
      },
      error: () => this.state.set('failed'),
    });
  }

  private load() {
    this.state.set('loading');
    this.wanted.next();
  }

  protected retry() {
    if (this.year()) this.load();
    else this.loadYears();
  }

  private once<T>(key: string, source: () => Observable<T>): Observable<T> {
    const known = this.loaded.get(key) as Observable<T> | undefined;
    const shared = known ?? source().pipe(shareReplay(1));
    this.loaded.set(key, shared);
    return shared;
  }

  /** No usa GET /students: esa consulta puede crear matrículas. */
  private request(): Observable<Data> {
    const kind = this.kind().id;
    const year = this.year()!;
    const range = this.range();
    const nothing: Data = { kind, pupils: [], report: null, assignments: [], teachers: [] };
    if (kind === 'teachers') {
      return this.once('teachers', () => this.admin.getAllTeachers().pipe(map(r => r.data)))
        .pipe(map(teachers => ({ ...nothing, teachers })));
    }
    const dates: Record<string, string> = kind === 'attendance' && range ? { startDate: range.from, endDate: range.to } : {};
    return forkJoin({
      pupils: this.once(`pupils ${year.id}`, () => forkJoin([
        this.admin.getAllEnrollments({ year: year.name }), this.admin.getAllParents(),
      ]).pipe(map(([enrollments, parents]) => pupilsOf(enrollments.data, parents.data)))),
      report: this.once(`${kind} ${year.id} ${range && dates['startDate'] ? range.id : ''}`,
        () => this.admin.getReport(kind, { academicYearId: year.id, ...dates })),
      assignments: kind === 'grades'
        ? this.once('assignments', () => this.admin.getAllTeacherAssignments().pipe(map(r => r.data))) : of([]),
      // Sin los bimestres se puede elegir por mes: no impiden ver el reporte.
      periods: kind === 'attendance'
        ? this.once(`periods ${year.id}`, () => this.admin.getAcademicYearPeriods(year.id).pipe(catchError(() => of([])))) : of(null),
    }).pipe(map(({ periods, ...data }) => {
      if (periods) this.periods.set(periods);
      return { ...nothing, ...data };
    }));
  }

  // ── Opciones ────────────────────────────────────────────────────────────────
  protected chooseKind(id: Kind) {
    this.tab.set(id);
    this.viewId.set('');
  }

  protected chooseView(id: string) {
    this.viewId.set(id);
  }

  protected chooseYear(name: string) {
    this.yearName.set(name);
    this.rangeId.set('');
    this.periodName.set('');
  }

  private readonly gradesWithData = computed(() => {
    const data = this.data();
    if (!data) return [];
    const names = data.kind === 'teachers' ? this.allLoads().flatMap(load => load.grades) : data.pupils.map(pupil => pupil.grade);
    return [...new Set(names)].filter(Boolean).sort(compareGrades);
  });
  protected readonly gradeOptions = computed(() => {
    const grades = this.gradesWithData();
    const levels = ['Inicial', 'Primaria', 'Secundaria'].map(level => ({ level, grades: grades.filter(grade => grade.endsWith(` ${level}`)) }));
    const others = grades.filter(grade => !levels.some(({ level }) => grade.endsWith(` ${level}`)));
    // El grado elegido en otro reporte sigue puesto, aunque aquí no tenga datos.
    const chosen = this.grade();
    if (chosen && !grades.some(grade => inGrade(grade, chosen))) others.push(chosen);
    return { others, levels: levels.filter(level => level.grades.length) };
  });

  /** Bimestres y meses ya empezados del año: se elige uno en vez de escribir dos fechas. */
  protected readonly ranges = computed(() => {
    const year = this.year();
    if (!year) return { periods: [], months: [] };
    const start = year.startDate.slice(0, 10);
    const today = limaToday();
    const end = year.endDate.slice(0, 10);
    const months: Range[] = [];
    for (let [y, m] = start.split('-').map(Number); ; m === 12 ? (y += 1, m = 1) : m += 1) {
      const from = `${y}-${String(m).padStart(2, '0')}-01`;
      if (from > end || from > today || months.length > 23) break;
      const name = new Date(`${from}T12:00:00Z`).toLocaleDateString('es-PE', { month: 'long', timeZone: 'UTC' }).replace('setiembre', 'septiembre');
      months.push({
        id: from.slice(0, 7), label: name.charAt(0).toUpperCase() + name.slice(1), from,
        to: `${from.slice(0, 8)}${new Date(Date.UTC(y, m, 0)).getUTCDate()}`,
      });
    }
    const periods = this.periods()
      .map(({ id, name, startDate, endDate }): Range => ({ id, label: name, from: startDate.slice(0, 10), to: endDate.slice(0, 10) }))
      .filter(period => period.from <= today);
    return { periods, months };
  });
  private readonly range = computed(() =>
    [...this.ranges().periods, ...this.ranges().months].find(range => range.id === this.rangeId()) ?? null,
  { equal: (a, b) => a?.from === b?.from && a?.to === b?.to });

  protected readonly scorePeriods = computed(() => {
    const report = this.of('grades')?.report;
    return report ? periodsWithScores(report) : [];
  });
  /** Mientras no se elija otro, el último periodo con notas. */
  protected readonly period = computed(() => {
    const periods = this.scorePeriods();
    return periods.includes(this.periodName()) ? this.periodName() : periods[periods.length - 1] ?? '';
  });
  protected choosePeriod(name: string) {
    this.periodName.set(name);
  }

  // ── Datos de cada reporte ───────────────────────────────────────────────────
  private of(kind: Kind): Data | null {
    const data = this.data();
    return data?.kind === kind ? data : null;
  }
  private readonly pupils = computed(() => (this.data()?.pupils ?? []).filter(pupil => inGrade(pupil.grade, this.grade())));

  private readonly feeReport = computed(() => {
    const report = this.of('payments')?.report;
    return report ? onlyGrade(report, this.grade()) : null;
  });
  protected readonly feeMonths = computed(() => feesByMonth(this.feeReport()));
  protected readonly fees = computed(() => {
    const report = this.feeReport();
    return report ? feeAccounts(report, this.data()!.pupils) : { months: [], accounts: [], removed: 0 };
  });
  private readonly debtors = computed(() => this.fees().accounts.filter(account => account.owed));
  protected readonly debtorGroups = computed(() => byGrade(this.debtors()).map(group => ({ ...group, owed: owedBy(group.rows) })));
  protected readonly accountGroups = computed(() => byGrade(this.fees().accounts).map(group => ({ ...group, owed: owedBy(group.rows) })));
  protected readonly feeTotals = computed(() => this.feeMonths().reduce(
    (sum, month) => ({ done: sum.done + month.done, alert: sum.alert + month.alert, rest: sum.rest + month.rest }),
    { done: 0, alert: 0, rest: 0 }));
  /** El mes con más por cobrar ocupa toda la barra; los demás, en proporción. */
  protected readonly fullMonth = computed(() => Math.max(1, ...this.feeMonths().map(m => m.done + m.alert + m.rest)));

  private readonly attendance = computed(() => {
    const data = this.of('attendance');
    return data?.report ? attendanceRows(onlyGrade(data.report, this.grade()), data.pupils) : [];
  });
  protected readonly absentees = computed(() => mostAbsent(this.attendance()));
  protected readonly attendanceGroups = computed(() => byGrade(this.attendance()));

  protected readonly sheets = computed(() => {
    const data = this.of('grades');
    if (!data?.report) return [];
    return gradeSheets(data.report, this.period(), data.pupils, data.assignments, this.year()?.id ?? '')
      .filter(sheet => inGrade(sheet.grade, this.grade()));
  });
  private readonly graded = computed(() => this.sheets().flatMap(sheet => sheet.rows));
  protected readonly failingGroups = computed(() => byGrade(this.graded().filter(row => row.failed.length)
    .sort((a, b) => b.failed.length - a.failed.length || a.average - b.average)));
  /** Cursos sin ninguna nota en el periodo y, si nadie registró, el grado entero. */
  protected readonly pending = computed(() => {
    const sheets = new Map(this.sheets().map(sheet => [sheet.grade, sheet]));
    const grades = new Set(this.pupils().filter(pupil => pupil.enrolled).map(pupil => pupil.grade));
    return [...grades].map(grade => ({ grade, text: sheets.has(grade) ? sheets.get(grade)!.missing.join(', ') : 'Todos los cursos' }))
      .filter(item => item.text);
  });

  private readonly enrolled = computed(() => this.pupils().filter(pupil => pupil.enrolled));
  protected readonly left = computed(() => this.pupils().filter(pupil => pupil.left));
  protected readonly lists = computed(() => {
    const groups = new Map<string, { title: string; rows: Pupil[] }>();
    const sections = sectionCounts(this.pupils());
    for (const pupil of this.enrolled()) {
      const several = sections.filter(count => count.grade === pupil.grade).length > 1;
      const title = `${pupil.grade || 'Sin grado'}${several ? `, sección ${pupil.section}` : ''}`;
      groups.set(title, { title, rows: [...(groups.get(title)?.rows ?? []), pupil] });
    }
    return [...groups.values()];
  });
  protected readonly counts = computed(() => {
    const rows = sectionCounts(this.pupils());
    const full = Math.max(1, ...rows.map(row => row.enrolled));
    return rows.map(row => ({
      ...row, share: row.enrolled / full,
      label: rows.filter(other => other.grade === row.grade).length > 1 ? `${row.grade} ${row.section}` : row.grade,
    }));
  });
  protected readonly unenrolled = computed(() => {
    const report = this.of('students')?.report;
    return report ? notEnrolled(report).filter(({ grade }) => inGrade(grade, this.grade())) : [];
  });
  private readonly incomplete = computed(() => this.enrolled().filter(pupil => missingData(pupil).length));
  protected readonly incompleteGroups = computed(() => byGrade(this.incomplete()));

  private readonly allLoads = computed(() => teacherLoads(this.of('teachers')?.teachers ?? [], this.year()?.id ?? ''));
  protected readonly loads = computed(() =>
    this.allLoads().filter(load => !this.grade() || load.grades.some(grade => inGrade(grade, this.grade()))));
  protected readonly fullLoad = computed(() => Math.max(1, ...this.loads().map(load => load.minutes)));

  // ── La cifra que resume la hoja ─────────────────────────────────────────────
  protected readonly band = computed((): Band | null => {
    switch (this.data()?.kind) {
      case 'payments': {
        const { done, alert, rest } = this.feeTotals();
        if (!done && !alert && !rest) return null;
        return {
          before: 'S/', figure: formatMoney(alert || done),
          text: alert ? `en retraso, de ${plural(this.debtors().length, 'alumno', 'alumnos')}` : 'cobrados. Nadie está en retraso',
          parts: [
            { tone: 'good', value: done, label: `S/ ${formatMoney(done)} cobrados` },
            { tone: 'late', value: alert, label: `S/ ${formatMoney(alert)} en retraso` },
            { tone: 'mid', value: rest, label: `S/ ${formatMoney(rest)} por vencer` },
          ],
        };
      }
      case 'attendance': {
        const sum = (key: 'present' | 'late' | 'justified' | 'absent') => this.attendance().reduce((total, row) => total + row[key], 0);
        if (!this.attendance().length) return null;
        return {
          figure: formatMoney(sum('absent')),
          text: sum('absent') ? `faltas sin justificar, de ${plural(this.absentees().length, 'alumno', 'alumnos')}` : 'faltas sin justificar',
          parts: [
            { tone: 'good', value: sum('present'), label: `${formatMoney(sum('present'))} asistencias` },
            { tone: 'mid', value: sum('late'), label: plural(sum('late'), 'tardanza', 'tardanzas') },
            { tone: 'soft', value: sum('justified'), label: plural(sum('justified'), 'falta justificada', 'faltas justificadas') },
            { tone: 'late', value: sum('absent'), label: `${formatMoney(sum('absent'))} sin justificar` },
          ],
        };
      }
      case 'grades': {
        const rows = this.graded();
        if (!rows.length) return null;
        const failing = (from: number, to: number) => rows.filter(row => row.failed.length >= from && row.failed.length <= to).length;
        const some = failing(1, Infinity);
        return {
          figure: String(some), text: `de ${plural(rows.length, 'alumno con notas tiene', 'alumnos con notas tienen')} cursos desaprobados`,
          parts: [
            { tone: 'good', value: failing(0, 0), label: `${failing(0, 0)} sin desaprobados` },
            { tone: 'mid', value: failing(1, 1), label: `${failing(1, 1)} con un curso` },
            { tone: 'soft', value: failing(2, 2), label: `${failing(2, 2)} con dos cursos` },
            { tone: 'late', value: failing(3, Infinity), label: `${failing(3, Infinity)} con tres o más` },
          ],
        };
      }
      case 'students': {
        const all = this.enrolled();
        if (!this.pupils().length) return null;
        if (this.view().id === 'faltan') {
          const some = this.incomplete().length;
          return {
            figure: String(some), text: `de ${plural(all.length, 'alumno matriculado', 'alumnos matriculados')} con datos por completar`,
            parts: [
              { tone: 'good', value: all.length - some, label: `${all.length - some} completos` },
              { tone: 'late', value: some, label: `${some} por completar` },
            ],
          };
        }
        const levels = ['Primaria', 'Secundaria'].map(level => ({ level, count: all.filter(pupil => inGrade(pupil.grade, level)).length }));
        return {
          figure: String(all.length), text: all.length === 1 ? 'alumno matriculado' : 'alumnos matriculados',
          parts: levels.filter(({ count }) => count && count < all.length)
            .map(({ level, count }, i) => ({ tone: i ? 'mid' : 'good', value: count, label: `${count} en ${level}` })),
        };
      }
      case 'teachers': {
        const loads = this.loads();
        if (!loads.length) return null;
        const teaching = loads.filter(load => load.count).length;
        return {
          figure: String(teaching), text: teaching === 1 ? 'profesor con cursos' : 'profesores con cursos',
          parts: teaching === loads.length ? [] : [
            { tone: 'good', value: teaching, label: `${teaching} con cursos` },
            { tone: 'late', value: loads.length - teaching, label: `${loads.length - teaching} sin cursos` },
          ],
        };
      }
      default: return null;
    }
  });

  protected readonly subtitle = computed(() => {
    const year = this.year()?.name ?? '';
    const parts = [
      this.grade() && (['Inicial', 'Primaria', 'Secundaria'].includes(this.grade()) ? `Toda ${this.grade()}` : this.grade()),
      this.kind().id === 'grades' ? this.period() : this.kind().id === 'attendance' ? this.range()?.label : '',
    ].filter(Boolean);
    return parts.length ? [...parts, year].join(', ') : `Año ${year}`;
  });
  protected readonly today = longDate(limaToday());

  // ── Descargar e imprimir ────────────────────────────────────────────────────
  /** La misma tabla que se ve, con el grado en su columna para poder ordenar y filtrar. */
  protected readonly table = computed((): Table => {
    const contact = (pupil: Pupil | null) => [pupil?.contact?.name ?? '', pupil?.contact?.phone ?? ''];
    switch (this.shown()) {
      case 'payments': return {
        columns: ['Grado', 'Alumno', 'Meses que debe', 'Debe (S/)', 'Apoderado', 'Teléfono'],
        rows: this.debtors().map(row => [row.grade, fullName(row.name), monthsText(row.late), row.owed, ...contact(row.pupil)]),
      };
      case 'payments-alumnos': return {
        columns: ['Grado', 'Alumno', ...this.fees().months, 'Debe (S/)'],
        rows: this.fees().accounts.map(row => [
          row.grade, fullName(row.name), ...this.fees().months.map(month => FEE_LABEL[row.fees.get(month)!] ?? ''), row.owed,
        ]),
      };
      case 'payments-meses': return {
        columns: ['Mes', 'Cobrado (S/)', 'En retraso (S/)', 'Por vencer (S/)'],
        rows: this.feeMonths().map((row: ShareRow) => [row.label, row.done, row.alert, row.rest]),
      };
      case 'attendance':
      case 'attendance-grados': return {
        columns: ['Grado', 'Alumno', 'Faltas sin justificar', 'Faltas justificadas', 'Tardanzas', 'Clases', 'Asistencia (%)', 'Apoderado', 'Teléfono'],
        rows: (this.view().id ? this.attendance() : this.absentees()).map(row => [
          row.grade, fullName(row.name), row.absent, row.justified, row.late, row.total, percent(row.rate), ...contact(row.pupil),
        ]),
      };
      case 'grades': return {
        columns: ['Grado', 'Alumno', 'Desaprobados', 'Cursos y notas', 'Apoderado', 'Teléfono'],
        rows: this.failingGroups().flatMap(group => group.rows).map(row => [
          row.grade, fullName(row.name), row.failed.length, row.failed.map(({ course, score }) => `${course} ${score}`).join(', '), ...contact(row.pupil),
        ]),
      };
      case 'grades-consolidado': {
        const courses = [...new Set(this.sheets().flatMap(sheet => sheet.courses.map(course => course.name)))].sort((a, b) => a.localeCompare(b, 'es'));
        return {
          columns: ['Grado', 'Alumno', ...courses, 'Promedio', 'Desaprobados'],
          rows: this.sheets().flatMap(sheet => sheet.rows.map(row => [
            row.grade, fullName(row.name),
            ...courses.map(name => row.scores[sheet.courses.findIndex(course => course.name === name)] ?? ''),
            round(row.average), row.failed.length,
          ])),
        };
      }
      case 'students': return {
        columns: ['Grado', 'Sección', 'Alumno', 'Código', 'DNI', 'Apoderado', 'Teléfono'],
        rows: this.enrolled().map(row => [row.grade, row.section, fullName(row.name), row.code, row.dni, ...contact(row)]),
      };
      case 'students-cuadro': return {
        columns: ['Grado', 'Sección', 'Matriculados', 'Retirados'],
        rows: this.counts().map(row => [row.grade, row.section, row.enrolled, row.left]),
      };
      case 'students-faltan': return {
        columns: ['Grado', 'Alumno', 'Falta registrar'],
        rows: this.incomplete().map(row => [row.grade, fullName(row.name), missingData(row).join(', ')]),
      };
      default: return {
        columns: ['Profesor', 'Cursos', 'Qué dicta', 'Horas por semana', 'Cursos sin horario', 'Cruces de horario'],
        rows: this.loads().map(row => [
          fullName(row.name), row.count, row.courses.join(', '), Math.round(row.minutes / 6) / 10, row.unscheduled, row.clashes.join('; '),
        ]),
      };
    }
  });

  private readonly fileName = computed(() => `${this.view().title}, ${this.subtitle()}`);

  protected download() {
    downloadCsv(plain(this.fileName()).replace(/[^a-z0-9]+/g, '-'), this.table().columns, this.table().rows);
  }

  /** El navegador propone el título de la página como nombre del PDF. */
  protected print() {
    const title = document.title;
    document.title = this.fileName();
    window.print();
    document.title = title;
  }

  // ── Textos ──────────────────────────────────────────────────────────────────
  protected readonly percent = percent;
  protected readonly round = round;
  protected readonly sentence = (words: string[]) => {
    const text = joinWords(words);
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  protected readonly short = (month: string) => month.slice(0, 3);
  protected readonly score = (value: number) => String(value).padStart(2, '0');
}

const owedBy = (rows: readonly Account[]) => rows.reduce((sum, row) => sum + row.owed, 0);
const round = (value: number) => Math.round(value * 10) / 10;
/** Hacia abajo: con una sola falta ya no se lee 100. */
const percent = (rate: number) => Math.floor(rate * 100);
