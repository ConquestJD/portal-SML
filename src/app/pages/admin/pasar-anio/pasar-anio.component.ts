import { Component, HostListener, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import {
  AcademicYearItem, AdminService, AssignmentItem, EnrollmentItem, isActiveAcademicYear,
} from '../../../services/admin.service';
import { GRADE_ORDER, gradeLevel, isLastGrade, nextGrade } from '../../../shared/utils/grade-progression';

/** Destinos que no son un grado. Vacío: el alumno se queda como está y sigue en la lista. */
const PENDING = '';
const GRADUATES = 'EGRESA';
const LEAVES = 'SE_RETIRA';

export interface PromotionRow {
  enrollmentId: string;
  studentId: string;
  name: string;
  code: string;
  grade: string;
  section: string;
  /** Con la cuenta suspendida no se matricula: el servidor dejaría la ficha activa y el acceso cerrado. */
  suspended: boolean;
  /** Ya tiene matrícula en el año nuevo; solo falta cerrar la anterior. */
  enrolledIn: string;
  destination: string;
}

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
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './pasar-anio.component.html',
  styleUrl: './pasar-anio.component.css',
})
export class PasarAnioComponent implements OnInit {
  readonly grades = GRADE_ORDER;
  readonly GRADUATES = GRADUATES;
  readonly LEAVES = LEAVES;

  loading = signal(true);
  error = signal('');
  running = signal(false);
  progress = signal('');
  result = signal<PromotionResult | null>(null);

  fromYear = signal<AcademicYearItem | null>(null);
  toYear = signal<AcademicYearItem | null>(null);
  rows = signal<PromotionRow[]>([]);
  oldAssignments = signal<AssignmentItem[]>([]);

  cancelFees = signal(false);
  removeCourses = signal(true);

  /** Secciones del año nuevo por grado y nombre. */
  private sections = signal(new Map<string, string>());

  promoting = computed(() => this.rows().filter(r => this.isGrade(r.destination)));
  leaving = computed(() => this.rows().filter(r => r.destination === GRADUATES || r.destination === LEAVES));
  pending = computed(() => this.rows().filter(r => r.destination === PENDING));

  canRun = computed(() =>
    !this.running() && !this.loading()
    && (this.pending().length < this.rows().length || (this.removeCourses() && this.oldAssignments().length > 0))
  );

  constructor(private adminService: AdminService) {}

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
      },
      error: () => this.failLoading(),
    });
  }

  private failLoading() {
    this.error.set('No se pudieron cargar los datos. Vuelve a intentarlo.');
    this.loading.set(false);
  }

  private toRow(e: EnrollmentItem, current?: EnrollmentItem): PromotionRow {
    const suspended = !!e.student.status && e.student.status !== 'ACTIVE';
    const grade = e.section?.grade ?? '';
    const suggested = nextGrade(grade) ?? (isLastGrade(grade) ? GRADUATES : PENDING);
    return {
      enrollmentId: e.id,
      studentId: e.student.id,
      name: `${e.student.user?.lastName ?? ''}, ${e.student.user?.firstName ?? ''}`.replace(/^, |, $/g, ''),
      code: e.student.studentCode,
      grade,
      section: e.section?.name?.trim() || 'A',
      suspended,
      enrolledIn: current ? `${current.section?.grade} ${current.section?.name}` : '',
      destination: current ? current.section.grade : suspended ? PENDING : suggested,
    };
  }

  choose(enrollmentId: string, destination: string) {
    this.rows.update(rows => rows.map(r => r.enrollmentId === enrollmentId ? { ...r, destination } : r));
  }

  /** La sección del año nuevo todavía no existe: se creará al pasar al alumno. */
  isNewSection(row: PromotionRow): boolean {
    return !row.enrolledIn && this.isGrade(row.destination)
      && !this.sections().has(this.sectionKey(row.destination, row.section));
  }

  isGrade(destination: string): boolean {
    return destination !== PENDING && destination !== GRADUATES && destination !== LEAVES;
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
    this.running.set(true);

    // De uno en uno: así cada sección se crea una sola vez y se sabe con quién falló.
    try {
      for (const [i, row] of chosen.entries()) {
        this.progress.set(`Alumno ${i + 1} de ${chosen.length}: ${row.name}`);
        await this.attempt(row.name, result, async () => {
          await this.moveStudent(row, from, to, result);
          if (this.isGrade(row.destination)) result.promoted++;
          else result.left++;
        });
      }
      for (const [i, a] of courses.entries()) {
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
    if (this.isGrade(row.destination)) {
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
