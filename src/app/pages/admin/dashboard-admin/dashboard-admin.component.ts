import {
  Component, DestroyRef, ElementRef, OnInit, WritableSignal, computed, inject, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError, exhaustMap, filter, forkJoin, map, timer } from 'rxjs';
import { AdminAnnouncement, DashboardService } from '../../../services/dashboard.service';
import {
  AcademicYearItem, AdminService, AssignmentItem, CampusAttendanceDay, CampusAttendanceRow, CourseItem,
  ReportResult, activeAcademicYear,
} from '../../../services/admin.service';
import { PEOPLE_SHARED, initials } from '../_shared';
import {
  coursesWithoutTeacher, dayAndMonth, debtors, enrolledCount, feesByMonth, findStudents, formatMoney, gateByGrade,
  limaToday, teachersWithoutCourses, withoutEnrollment, yearPhase,
} from './dashboard-admin.data';

/** Cada área carga por su cuenta: si una falla, las demás siguen sirviendo. */
interface Load<T> {
  data: T | null;
  failed: boolean;
}

interface School {
  years: AcademicYearItem[];
  students: ReportResult;
  teachers: ReportResult;
  courses: CourseItem[];
  assignments: AssignmentItem[];
}

const GATE_REFRESH_MS = 30_000;
const ABSENT_SHOWN = 7;
const DEBTORS_SHOWN = 6;
const NEWS_SHOWN = 3;

const AUDIENCE: Record<string, string> = {
  STUDENT: 'alumnos', PARENT: 'padres', TEACHER: 'profesores', ADMIN: 'administradores',
};

@Component({
  selector: 'app-dashboard-admin',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, ...PEOPLE_SHARED],
  templateUrl: './dashboard-admin.component.html',
  styleUrl: './dashboard-admin.component.css',
})
export class DashboardAdminComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly dashboard = inject(DashboardService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly gate = signal<Load<CampusAttendanceDay>>({ data: null, failed: false });
  protected readonly fees = signal<Load<ReportResult>>({ data: null, failed: false });
  protected readonly school = signal<Load<School>>({ data: null, failed: false });
  protected readonly news = signal<Load<AdminAnnouncement[]>>({ data: null, failed: false });

  protected readonly money = formatMoney;
  protected readonly initials = initials;

  // ── El día y el año escolar ─────────────────────────────────────────────────
  /** La fecha la da el servidor: así coincide con el ingreso aunque el equipo tenga mal el reloj. */
  protected readonly today = computed(() => this.gate().data?.date ?? limaToday());
  protected readonly todayLabel = computed(() => {
    const label = dayAndMonth(this.today(), true).replace(',', '');
    return label.charAt(0).toUpperCase() + label.slice(1);
  });
  protected readonly year = computed(() => activeAcademicYear(this.school().data?.years));
  protected readonly phase = computed(() => yearPhase(this.year(), this.today()));
  protected readonly yearStart = computed(() => dayAndMonth(this.year()!.startDate));
  protected readonly yearEnd = computed(() => dayAndMonth(this.year()!.endDate));
  protected readonly previousYear = computed(() => {
    const current = this.year();
    return this.school().data?.years.find(y => !!current && y.startDate < current.startDate) ?? null;
  });

  // ── Ingreso de hoy ──────────────────────────────────────────────────────────
  protected readonly roster = computed(() => this.gate().data?.roster ?? []);
  protected readonly arrived = computed(() => this.gate().data?.total ?? 0);
  protected readonly late = computed(() => this.gate().data?.late ?? 0);
  protected readonly onTime = computed(() => this.arrived() - this.late());
  protected readonly students = computed(() => new Map(this.roster().map(({ student }) => [student.id, student])));
  protected readonly grades = computed(() => gateByGrade(this.roster()));
  protected readonly absent = computed(() => this.roster().filter(row => row.status === 'ABSENT'));
  protected readonly absentShown = computed(() => this.absent().slice(0, ABSENT_SHOWN));
  /** Fuera del año escolar no se espera a nadie, salvo que alguien haya pasado su carnet. */
  protected readonly schoolDay = computed(() => this.phase() === 'open' || this.arrived() > 0);

  // ── Buscador ────────────────────────────────────────────────────────────────
  protected readonly query = signal('');
  protected readonly found = computed(() => findStudents(this.roster(), this.query()));

  // ── Pensiones ───────────────────────────────────────────────────────────────
  protected readonly months = computed(() => feesByMonth(this.fees().data));
  protected readonly collected = computed(() => this.months().reduce((sum, m) => sum + m.done, 0));
  protected readonly overdue = computed(() => this.months().reduce((sum, m) => sum + m.alert, 0));
  protected readonly upcoming = computed(() => this.months().reduce((sum, m) => sum + m.rest, 0));
  /** El mes con más por cobrar llega hasta arriba; los demás, en proporción. */
  protected readonly fullMonth = computed(() => Math.max(...this.months().map(m => m.done + m.alert + m.rest)));
  protected readonly debtors = computed(() => debtors(this.fees().data, this.roster()));
  protected readonly debtorsShown = computed(() => this.debtors().slice(0, DEBTORS_SHOWN));

  // ── Matrícula y cursos ──────────────────────────────────────────────────────
  protected readonly enrolled = computed(() => enrolledCount(this.school().data?.students ?? null));
  protected readonly notEnrolled = computed(() => withoutEnrollment(this.school().data?.students ?? null));
  protected readonly idleTeachers = computed(() => teachersWithoutCourses(this.school().data?.teachers ?? null));
  protected readonly orphanCourses = computed(() => {
    const school = this.school().data;
    const year = this.year();
    return school && year ? coursesWithoutTeacher(school.courses, school.assignments, year.id) : [];
  });
  protected readonly noCourses = computed(() => this.school().data?.courses.length === 0);
  protected readonly schoolComplete = computed(() =>
    this.phase() === 'open' && this.enrolled() > 0 && !this.noCourses()
    && !this.notEnrolled().length && !this.orphanCourses().length && !this.idleTeachers().length);

  ngOnInit() {
    this.watchGate();
    this.loadFees();
    this.loadSchool();
    this.loadNews();
  }

  /** Se actualiza solo mientras la pestaña está a la vista. */
  private watchGate() {
    timer(0, GATE_REFRESH_MS).pipe(
      filter(tick => tick === 0 || (!document.hidden && this.schoolDay())),
      exhaustMap(() => this.admin.getCampusAttendance().pipe(catchError(() => {
        this.gate.update(({ data }) => ({ data, failed: true }));
        return EMPTY;
      }))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(data => this.gate.set({ data, failed: false }));
  }

  protected loadGate() {
    this.load(this.gate, this.admin.getCampusAttendance());
  }

  protected loadFees() {
    this.load(this.fees, this.admin.getReport('payments'));
  }

  /** No usa GET /students: esa consulta puede crear matrículas. */
  protected loadSchool() {
    this.load(this.school, forkJoin({
      years: this.admin.getAcademicYears(),
      students: this.admin.getReport('students'),
      teachers: this.admin.getReport('teachers'),
      courses: this.admin.getAllCourses().pipe(map(r => r.data)),
      assignments: this.admin.getAllTeacherAssignments().pipe(map(r => r.data)),
    }));
  }

  protected loadNews() {
    this.load(this.news, this.dashboard.getAdminDashboard().pipe(
      map(data => (data.recentAnnouncements ?? []).slice(0, NEWS_SHOWN)),
    ));
  }

  private load<T>(target: WritableSignal<Load<T>>, source: Observable<T>) {
    target.update(({ data }) => ({ data, failed: false }));
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => target.set({ data, failed: false }),
      error: () => target.update(({ data }) => ({ data, failed: true })),
    });
  }

  /** Hasta cuatro nombres y cuántos quedan. */
  protected names(people: string[]): string {
    const rest = people.length - 4;
    return people.slice(0, 4).join(', ') + (rest > 0 ? ` y ${rest} más` : '');
  }

  // ── Buscador: teclado ───────────────────────────────────────────────────────
  protected openFirst() {
    const first = this.found()[0];
    if (first) void this.router.navigate(['/admin/estudiantes', first.student.id]);
  }

  protected moveInResults(event: Event, step: 1 | -1) {
    const links = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('a')];
    if (!links.length) return;
    event.preventDefault();
    const next = links.indexOf(document.activeElement as HTMLElement) + step;
    if (next < 0) this.searchInput()?.nativeElement.focus();
    else links[Math.min(next, links.length - 1)].focus();
  }

  protected clearSearch(returnFocus: boolean) {
    this.query.set('');
    const input = this.searchInput()?.nativeElement;
    if (!input) return;
    input.value = '';
    if (returnFocus) input.focus();
  }

  protected leaveSearch(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (!(event.currentTarget as HTMLElement).contains(next)) this.clearSearch(false);
  }

  protected arrival(row: CampusAttendanceRow): string {
    if (!this.schoolDay()) return '';
    if (!row.scannedAt) return 'Sin ingreso hoy';
    const time = new Date(row.scannedAt).toLocaleTimeString('es-PE', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima',
    });
    return `Ingresó ${time}`;
  }

  // ── Comunicados ─────────────────────────────────────────────────────────────
  protected newsDate(item: AdminAnnouncement): string {
    const raw = item.publishedAt ?? item.createdAt;
    return raw ? dayAndMonth(limaToday(new Date(raw))) : '';
  }

  protected newsAudience(item: AdminAnnouncement): string {
    const names = (item.targetRoles ?? []).map(role => AUDIENCE[role]).filter(Boolean);
    return names.length ? `Para ${new Intl.ListFormat('es').format(names)}` : '';
  }

  protected newsText(item: AdminAnnouncement): string {
    return (item.content ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}
