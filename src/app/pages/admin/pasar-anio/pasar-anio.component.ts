import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, computed, effect, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import {
  AcademicYearItem, AdminService, AssignmentItem, EnrollmentItem, isActiveAcademicYear,
} from '../../../services/admin.service';
import { GRADE_ORDER, gradeLevel } from '../../../shared/utils/grade-progression';
import { AdminIconComponent, AdminPageHeadComponent, GradeNamePipe, formatMoney, joinWords, limaToday, matchesWords, plural } from '../_shared';
import { Fees, feesOf, followingYear } from '../configuracion-admin/configuracion.data';
import { GRADUATES, LEAVES, Outcome, PENDING, PromotionRow, isGrade, outcomeOf, planByGrade, suggestedDestination } from './pasar-anio.data';

/** Con pocos alumnos a la vista no hace falta abrir grado por grado. */
const FEW = 20;

interface PromotionResult {
  promoted: number;
  left: number;
  cancelledFees: number;
  removedCourses: number;
  failures: string[];
  interrupted: boolean;
}

/** Sin conexión o sin sesión fallarían también todos los alumnos siguientes. */
class InterruptedError extends Error {}

@Component({
  selector: 'app-pasar-anio',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminIconComponent, AdminPageHeadComponent, GradeNamePipe],
  templateUrl: './pasar-anio.component.html',
  styleUrl: './pasar-anio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasarAnioComponent implements OnInit {
  readonly GRADUATES = GRADUATES;
  readonly LEAVES = LEAVES;

  loading = signal(true);
  error = signal('');
  running = signal(false);
  progress = signal('');
  /** Parte ya hecha, de 0 a 100. */
  advance = signal(0);
  result = signal<PromotionResult | null>(null);

  fromYear = signal<AcademicYearItem | null>(null);
  toYear = signal<AcademicYearItem | null>(null);
  rows = signal<PromotionRow[]>([]);
  oldAssignments = signal<AssignmentItem[]>([]);

  cancelFees = signal(false);
  removeCourses = signal(true);

  /** Secciones del año nuevo por grado y nombre. */
  private sections = signal(new Map<string, string>());

  /** Lo elegido a mano: si algo falla y la lista se vuelve a cargar, no se pierde. */
  private readonly chosen = new Map<string, string>();

  promoting = computed(() => this.rows().filter(r => isGrade(r.destination)));
  leaving = computed(() => this.rows().filter(r => r.destination === GRADUATES || r.destination === LEAVES));
  pending = computed(() => this.rows().filter(r => r.destination === PENDING));

  canRun = computed(() =>
    !this.running() && !this.loading()
    && (this.pending().length < this.rows().length || (this.removeCourses() && this.oldAssignments().length > 0))
  );

  // ── Lo que se ve ────────────────────────────────────────────────────────────

  protected readonly plural = plural;
  protected readonly view = signal<Outcome | ''>('');
  protected readonly query = signal('');
  protected readonly views = computed(() => {
    const count = (outcome: Outcome) => this.rows().filter(r => outcomeOf(r) === outcome).length;
    return [
      { id: '' as const, label: 'Todos', count: this.rows().length, alert: false },
      { id: 'decidir' as const, label: 'Por decidir', count: count('decidir'), alert: true },
      { id: 'suben' as const, label: 'Suben de grado', count: count('suben'), alert: false },
      { id: 'repiten' as const, label: 'Repiten', count: count('repiten'), alert: false },
      { id: 'salen' as const, label: 'Egresan o se retiran', count: count('salen'), alert: false },
    ];
  });
  /** Quien cambia de destino sigue a la vista hasta cambiar de pestaña: se puede corregir ahí mismo. */
  private readonly touched = signal<ReadonlySet<string>>(new Set());
  protected readonly shown = computed(() => this.rows().filter(r =>
    (!this.view() || outcomeOf(r) === this.view() || this.touched().has(r.enrollmentId)) && matchesWords(this.query(), r.name, r.code)));
  protected readonly plan = computed(() => planByGrade(this.shown()));
  /** Grados que se abrieron o cerraron a mano. */
  private readonly toggled = signal<ReadonlySet<string>>(new Set());
  private readonly allOpen = computed(() => !!this.view() || !!this.query().trim() || this.rows().length <= FEW);
  protected readonly suspended = computed(() => this.shown().filter(r => r.suspended && r.destination === PENDING).length);

  protected isOpen = (grade: string) => this.allOpen() !== this.toggled().has(grade);

  protected toggle(grade: string) {
    this.toggled.update(set => {
      const next = new Set(set);
      if (!next.delete(grade)) next.add(grade);
      return next;
    });
  }

  protected show(view: Outcome | '') {
    this.view.set(view);
    this.touched.set(new Set());
    this.toggled.set(new Set());
  }

  protected search(query: string) {
    this.query.set(query);
    this.toggled.set(new Set());
  }

  /** El año que hay que abrir si todavía no hay a cuál pasar. */
  protected readonly missingYear = computed(() => followingYear(this.toYear(), limaToday()).name);

  // ── Lo que cambia al pasar ──────────────────────────────────────────────────

  /** Pensiones sin pagar del año anterior. `null` si no se pudieron contar. */
  protected readonly unpaid = signal<Fees | null>(null);
  protected readonly money = (amount: number) => `S/\u00a0${formatMoney(amount)}`;
  protected readonly teachers = computed(() => new Set(this.oldAssignments().map(a => a.teacher?.id)).size);
  /** "118 pasan a 2027, 11 egresan o se retiran y 4 se quedan en 2026." */
  protected readonly outcome = computed(() => {
    const [promoting, leaving, pending] = [this.promoting().length, this.leaving().length, this.pending().length];
    const parts = [
      promoting && `${promoting} ${promoting === 1 ? 'pasa' : 'pasan'} a ${this.toYear()?.name}`,
      leaving && `${leaving} ${leaving === 1 ? 'egresa o se retira' : 'egresan o se retiran'}`,
      pending && `${pending} ${pending === 1 ? 'se queda' : 'se quedan'} en ${this.fromYear()?.name} por ahora`,
    ].filter(Boolean) as string[];
    return parts.length ? `${joinWords(parts)}.` : '';
  });

  private readonly resultTitle = viewChild<ElementRef<HTMLElement>>('resultTitle');

  constructor(private adminService: AdminService) {
    // El resultado sale arriba y el botón puede estar abajo: el foco va a lo que pasó.
    effect(() => this.resultTitle()?.nativeElement.focus());
  }

  ngOnInit() { this.load(); }

  /** Cerrar la pestaña a mitad deja alumnos sin pasar; al volver siguen en la lista. */
  @HostListener('window:beforeunload', ['$event'])
  warnBeforeClosing(event: Event) {
    if (this.running()) event.preventDefault();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.adminService.getAcademicYears().subscribe({
      next: years => {
        const to = years.find(y => isActiveAcademicYear(y.status)) ?? null;
        const from = years
          .filter(y => to && y.startDate < to.startDate)
          .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;
        this.toYear.set(to);
        this.fromYear.set(from);
        if (to && from) this.loadStudents(from, to);
        else this.loading.set(false);
      },
      error: () => this.failLoading(),
    });
  }

  private loadStudents(from: AcademicYearItem, to: AcademicYearItem) {
    forkJoin({
      old: this.adminService.getAllEnrollments({ year: from.name }),
      current: this.adminService.getAllEnrollments({ year: to.name }),
      sections: this.adminService.getSections({ academicYearId: to.id }),
      assignments: this.adminService.getAllTeacherAssignments(),
    }).subscribe({
      next: ({ old, current, sections, assignments }) => {
        const enrolled = new Map(current.data.map(e => [e.student.id, e]));
        this.sections.set(new Map(sections.data.map(s => [this.sectionKey(s.grade, s.name), s.id])));
        this.oldAssignments.set(assignments.data.filter(a =>
          a.isActive && (a.academicYearId ?? a.section?.academicYearId) === from.id
        ));
        this.rows.set(
          old.data
            .filter(e => e.status === 'ACTIVE' && e.academicYear.id === from.id)
            .map(e => this.toRow(e, enrolled.get(e.student.id)))
            .sort((a, b) => this.gradeRank(a.grade) - this.gradeRank(b.grade) || a.name.localeCompare(b.name, 'es')),
        );
        this.loading.set(false);
        if (this.rows().length) this.countFees(from);
      },
      error: () => this.failLoading(),
    });
  }

  private countFees(from: AcademicYearItem) {
    this.adminService.getReport('payments', { academicYearId: from.id }).subscribe({
      next: report => this.unpaid.set(feesOf([report])),
      error: () => this.unpaid.set(null),
    });
  }

  private failLoading() {
    this.error.set('No se pudieron cargar los datos. Vuelve a intentarlo.');
    this.loading.set(false);
  }

  private toRow(e: EnrollmentItem, current?: EnrollmentItem): PromotionRow {
    const suspended = !!e.student.status && e.student.status !== 'ACTIVE';
    const grade = e.section?.grade ?? '';
    const lastName = e.student.user?.lastName?.trim() ?? '';
    const firstName = e.student.user?.firstName?.trim() ?? '';
    const chosen = this.chosen.get(e.id);
    const suggested = chosen !== undefined && !(suspended && isGrade(chosen)) ? chosen : suspended ? PENDING : suggestedDestination(grade);
    return {
      enrollmentId: e.id,
      studentId: e.student.id,
      name: `${lastName}, ${firstName}`.replace(/^, |, $/g, ''),
      lastName,
      firstName,
      code: e.student.studentCode,
      grade,
      section: e.section?.name?.trim() || 'A',
      suspended,
      enrolledIn: current?.section?.grade ?? '',
      destination: current ? current.section.grade : suggested,
    };
  }

  choose(enrollmentId: string, destination: string) {
    this.chosen.set(enrollmentId, destination);
    this.touched.update(set => new Set(set).add(enrollmentId));
    this.rows.update(rows => rows.map(r => r.enrollmentId === enrollmentId ? { ...r, destination } : r));
  }

  async run() {
    const from = this.fromYear();
    const to = this.toYear();
    if (!from || !to || !this.canRun() || !confirm(this.summary(from, to))) return;

    const chosen = this.rows().filter(r => r.destination !== PENDING);
    const courses = this.removeCourses() ? this.oldAssignments() : [];
    const result: PromotionResult = {
      promoted: 0, left: 0, cancelledFees: 0, removedCourses: 0, failures: [], interrupted: false,
    };
    this.result.set(null);
    this.error.set('');
    this.advance.set(0);
    this.running.set(true);
    const total = chosen.length + courses.length;

    // De uno en uno: así cada sección se crea una sola vez y se sabe con quién falló.
    try {
      for (const [i, row] of chosen.entries()) {
        this.advance.set(Math.round(i / total * 100));
        this.progress.set(`Alumno ${i + 1} de ${chosen.length}: ${row.name}`);
        await this.attempt(row.name, result, async () => {
          await this.moveStudent(row, from, to, result);
          if (isGrade(row.destination)) result.promoted++;
          else result.left++;
        });
      }
      for (const [i, a] of courses.entries()) {
        this.advance.set(Math.round((chosen.length + i) / total * 100));
        this.progress.set(`Curso ${i + 1} de ${courses.length}: ${a.course?.name ?? ''}`);
        await this.attempt(`Curso ${a.course?.name ?? ''}`, result, async () => {
          await firstValueFrom(this.adminService.updateTeacherAssignment(a.id, { isActive: false }));
          result.removedCourses++;
        });
      }
    } catch (err) {
      if (!(err instanceof InterruptedError)) throw err;
      result.interrupted = true;
    } finally {
      this.running.set(false);
      this.progress.set('');
      this.result.set(result);
      this.load();
    }
  }

  /**
   * Cerrar la matrícula anterior va siempre al final: si algo falla antes, el alumno sigue en la
   * lista y se puede repetir. Retirarlo del año viejo después de matricularlo en el nuevo le
   * cancelaría las pensiones nuevas, por eso quien pasa queda como «Completado».
   */
  private async moveStudent(
    row: PromotionRow, from: AcademicYearItem, to: AcademicYearItem, result: PromotionResult,
  ) {
    if (isGrade(row.destination)) {
      if (!row.enrolledIn) {
        const sectionId = await this.sectionFor(row.destination, row.section, to.id);
        await firstValueFrom(this.adminService.createEnrollment({
          studentId: row.studentId, sectionId, academicYearId: to.id,
        }));
      }
    } else {
      // Con el grado anterior seguiría saliendo en las listas de los profesores del año nuevo.
      await firstValueFrom(this.adminService.updateStudent(row.studentId, {
        grade: row.destination === GRADUATES ? 'Egresado' : 'Retirado',
      }));
    }
    if (this.cancelFees()) await this.cancelUnpaidFees(row.studentId, from, to, result);
    await firstValueFrom(this.adminService.updateEnrollment(row.enrollmentId, {
      status: row.destination === LEAVES ? 'WITHDRAWN' : 'COMPLETED',
    }));
  }

  private async sectionFor(grade: string, name: string, academicYearId: string): Promise<string> {
    const key = this.sectionKey(grade, name);
    const known = this.sections().get(key);
    if (known) return known;
    const created = await firstValueFrom(this.adminService.createSection({
      name, grade, level: gradeLevel(grade), academicYearId, capacity: 30,
    }));
    this.sections.update(map => new Map(map).set(key, created.id));
    return created.id;
  }

  private async cancelUnpaidFees(
    studentId: string, from: AcademicYearItem, to: AcademicYearItem, result: PromotionResult,
  ) {
    const year = from.startDate.slice(0, 4);
    const payments = await firstValueFrom(this.adminService.getStudentPayments(studentId));
    const unpaid = payments.filter(p =>
      p.category === 'pension' && (p.status === 'PENDING' || p.status === 'OVERDUE') && p.dueDate?.startsWith(year)
    );
    for (const p of unpaid) {
      await firstValueFrom(
        this.adminService.updateStudentPayment(studentId, p.id, 'CANCELLED', `Anulada al pasar a ${to.name}`),
      );
      result.cancelledFees++;
    }
  }

  private async attempt(label: string, result: PromotionResult, work: () => Promise<void>) {
    try {
      await work();
    } catch (err) {
      const { status, error } = (err ?? {}) as { status?: number; error?: { error?: { message?: string | string[] } } };
      if (status === 0 || status === 401) {
        result.failures.push(`${label}: se perdió la conexión o la sesión.`);
        throw new InterruptedError();
      }
      const message = error?.error?.message;
      result.failures.push(`${label}: ${[message ?? 'no se pudo completar'].flat().join('. ')}`);
    }
  }

  private summary(from: AcademicYearItem, to: AcademicYearItem): string {
    const lines = [`Vas a cambiar datos reales de ${from.name} a ${to.name}:`];
    const promoting = this.promoting().length;
    const leaving = this.leaving().length;
    const pending = this.pending().length;
    if (promoting) lines.push(`• ${promoting} ${promoting === 1 ? 'alumno pasa' : 'alumnos pasan'} a ${to.name}, con sus pensiones nuevas.`);
    if (leaving) lines.push(`• ${leaving} ${leaving === 1 ? 'alumno egresa o se retira' : 'alumnos egresan o se retiran'}.`);
    if (pending) lines.push(`• ${pending} ${pending === 1 ? 'se queda' : 'se quedan'} en ${from.name} por ahora.`);
    if (promoting + leaving) {
      lines.push(this.cancelFees()
        ? `• Se anulan sus pensiones de ${from.name} sin pagar.`
        : `• Sus pensiones de ${from.name} sin pagar se siguen debiendo.`);
    }
    if (this.removeCourses() && this.oldAssignments().length) {
      lines.push(`• Se quitan ${this.oldAssignments().length} cursos asignados en ${from.name}.`);
    }
    lines.push('', 'No hay un botón para deshacerlo. ¿Ya tienes una copia de seguridad y quieres continuar?');
    return lines.join('\n');
  }

  private gradeRank(grade: string): number {
    const i = GRADE_ORDER.findIndex(g => g.toLowerCase() === grade.trim().toLowerCase());
    return i < 0 ? GRADE_ORDER.length : i;
  }

  private sectionKey(grade: string, name: string): string {
    return `${grade} ${name}`.trim().toLowerCase().replace(/\s+/g, ' ');
  }
}
