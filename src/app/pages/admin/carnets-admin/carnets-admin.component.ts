import { Component, DestroyRef, EnvironmentInjector, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, map, of, switchMap } from 'rxjs';
import {
  AcademicYearItem, AdminService, CampusAttendanceDay, EnrollmentItem, activeAcademicYear,
} from '../../../services/admin.service';
import {
  Load, PEOPLE_SHARED, byLastName, compareGrades, fullName, keepFilters, matchesWords, personName, plural,
} from '../_shared';
import { Carnet, CarnetFaceComponent } from './carnet-face.component';
import { CARNETS_PER_SHEET, printStudentCarnets } from './print-carnet';

interface Holder extends Carnet {
  id: string;
}

@Component({
  selector: 'app-carnets-admin',
  standalone: true,
  imports: [FormsModule, RouterLink, CarnetFaceComponent, ...PEOPLE_SHARED],
  templateUrl: './carnets-admin.component.html',
  styleUrl: './carnets-admin.component.css',
})
export class CarnetsAdminComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(EnvironmentInjector);

  protected readonly plural = plural;
  protected readonly fullName = fullName;

  protected readonly state = signal<Load>('loading');
  protected readonly years = signal<AcademicYearItem[]>([]);
  private readonly holders = signal<Holder[]>([]);

  // ── Qué carnets se ven ──────────────────────────────────────────────────────
  protected readonly view = signal('');
  protected readonly grade = signal('');
  protected readonly query = signal('');
  protected readonly paper = signal('');
  private readonly yearName = signal('');

  protected readonly year = computed(() => this.years().find(y => y.name === this.yearName()) ?? activeAcademicYear(this.years()));
  protected readonly grades = computed(() => [...new Set(this.holders().map(holder => holder.grade))].filter(Boolean).sort(compareGrades));

  protected readonly views = computed(() => {
    const all = this.holders();
    const missing = all.filter(holder => !holder.photo).length;
    return [
      { id: '', label: 'Todos', count: all.length },
      { id: 'con-foto', label: 'Con foto', count: all.length - missing },
      { id: 'sin-foto', label: 'Sin foto', count: missing, alert: true },
    ];
  });

  protected readonly shown = computed(() => this.holders().filter(holder =>
    (!this.view() || !!holder.photo === (this.view() === 'con-foto'))
    && (!this.grade() || holder.grade === this.grade())
    && matchesWords(this.query(), holder.firstName, holder.lastName, holder.code),
  ));

  protected readonly groups = computed(() => {
    const groups = new Map<string, Holder[]>();
    for (const holder of this.shown()) groups.set(holder.grade, [...(groups.get(holder.grade) ?? []), holder]);
    return [...groups].map(([grade, holders]) => ({ grade: grade || 'Sin grado', holders }));
  });

  // ── Qué se imprime: los elegidos o, si no hay ninguno, los que se ven ───────
  protected readonly picked = signal<ReadonlySet<string>>(new Set());
  protected readonly toPrint = computed(() => {
    const picked = this.picked();
    return picked.size ? this.holders().filter(holder => picked.has(holder.id)) : this.shown();
  });
  protected readonly sheets = computed(() => Math.ceil(this.toPrint().length / CARNETS_PER_SHEET));
  protected readonly toPrintWithoutPhoto = computed(() => this.toPrint().filter(holder => !holder.photo).length);

  protected readonly opened = signal<Holder | null>(null);

  constructor() {
    keepFilters({ vista: this.view, grado: this.grade, buscar: this.query, papel: this.paper, anio: this.yearName });
  }

  ngOnInit() {
    this.load();
  }

  /** No usa GET /students: esa consulta puede crear matrículas. Las fotos vienen con el ingreso del día. */
  protected load() {
    this.state.set('loading');
    this.admin.getAcademicYears().pipe(
      switchMap(years => {
        this.years.set(years ?? []);
        const year = this.year();
        if (!year) return of([]);
        return forkJoin([this.admin.getAllEnrollments({ year: year.name }), this.admin.getCampusAttendance()])
          .pipe(map(([enrollments, day]) => holdersOf(enrollments.data, day, year.name)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: holders => {
        this.holders.set(holders);
        this.state.set('ready');
      },
      error: () => this.state.set('failed'),
    });
  }

  protected chooseYear(name: string) {
    this.yearName.set(name);
    this.grade.set('');
    this.picked.set(new Set());
    this.load();
  }

  protected pick(id: string, chosen: boolean) {
    const next = new Set(this.picked());
    if (chosen) next.add(id);
    else next.delete(id);
    this.picked.set(next);
  }

  protected clearPicked() {
    this.picked.set(new Set());
  }

  protected print(holders: readonly Holder[]) {
    printStudentCarnets(holders, this.paper() === 'tarjeta' ? 'card' : 'a4', this.injector);
  }
}

/** Un carnet por alumno que puede ingresar: matriculado y con la cuenta activa. */
export function holdersOf(enrollments: readonly EnrollmentItem[], day: CampusAttendanceDay, year: string): Holder[] {
  const photos = new Map([...(day.roster ?? []), ...(day.records ?? [])].map(({ student }) => [student.id, student.photoUrl]));
  const holders = new Map<string, Holder>();
  for (const { student, section, status } of enrollments) {
    if (status !== 'ACTIVE' && status !== 'COMPLETED') continue;
    if ((student.status ?? 'ACTIVE') !== 'ACTIVE' || !student.studentCode) continue;
    holders.set(student.id, {
      ...personName(student), id: student.id, grade: section?.grade ?? '', code: student.studentCode, year,
      photo: photos.get(student.id) || null,
    });
  }
  return [...holders.values()].sort((a, b) => compareGrades(a.grade, b.grade) || byLastName(a, b));
}
