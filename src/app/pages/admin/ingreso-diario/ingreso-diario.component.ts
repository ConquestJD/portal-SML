import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, filter, interval, map, merge, of, switchMap } from 'rxjs';
import { AcademicYearItem, AdminService, CampusAttendanceDay, activeAcademicYear } from '../../../services/admin.service';
import {
  Load, PEOPLE_SHARED, dayAndMonth, fullName, gradeName, initials, keepFilters, limaToday, matchesWords, plural,
} from '../_shared';
import { Contact, contactsOf } from '../_shared/contacts';
import { downloadCsv } from '../_shared/csv';
import { addDays, byGrade, dayKind, entriesOf, tally } from './ingreso-diario.data';

const REFRESH_MS = 15_000;

const STATUS = {
  PRESENT: { label: 'A tiempo', icon: 'check' },
  LATE: { label: 'Tardanza', icon: 'clock' },
  ABSENT: { label: 'Sin ingreso', icon: 'alert' },
} as const;

/** `?filter=absent` llega desde el dashboard. */
const FILTERS: Record<string, keyof typeof STATUS> = { absent: 'ABSENT', late: 'LATE', present: 'PRESENT' };

@Component({
  selector: 'app-ingreso-diario',
  standalone: true,
  imports: [FormsModule, RouterLink, ...PEOPLE_SHARED],
  templateUrl: './ingreso-diario.component.html',
  styleUrl: './ingreso-diario.component.css',
})
export class IngresoDiarioComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly plural = plural;
  protected readonly fullName = fullName;
  protected readonly initials = initials;
  protected readonly statuses = STATUS;

  // ── El día ──────────────────────────────────────────────────────────────────
  /** Vacía: el día de hoy, según el servidor. */
  private readonly chosenDate = signal('');
  protected readonly state = signal<Load>('loading');
  protected readonly stale = signal(false);
  private readonly day = signal<CampusAttendanceDay | null>(null);
  private readonly contacts = signal<ReadonlyMap<string, Contact> | null>(null);
  /** Sin esa lista no se puede afirmar que un alumno no tiene apoderado. */
  protected readonly contactsReady = computed(() => !!this.contacts());
  private readonly years = signal<AcademicYearItem[]>([]);
  private readonly wanted = new Subject<void>();

  protected readonly today = signal(limaToday());
  protected readonly date = computed(() => this.chosenDate() || this.today());
  protected readonly isToday = computed(() => this.date() === this.today());
  protected readonly dateLabel = computed(() => {
    const day = dayAndMonth(this.date(), true).replace(',', '');
    if (this.isToday()) return `Hoy, ${day}`;
    return `${day.charAt(0).toUpperCase()}${day.slice(1)} de ${this.date().slice(0, 4)}`;
  });
  /** El año escolar de ese día; si cae fuera de todos, el año en curso. */
  private readonly year = computed(() =>
    this.years().find(year => this.date() >= year.startDate.slice(0, 10) && this.date() <= year.endDate.slice(0, 10))
    ?? activeAcademicYear(this.years()));
  protected readonly cutoff = computed(() => this.day()?.lateCutoff ?? '');

  // ── Quiénes ─────────────────────────────────────────────────────────────────
  protected readonly view = signal('');
  protected readonly grade = signal('');
  protected readonly query = signal('');

  protected readonly entries = computed(() => entriesOf(this.day(), this.contacts() ?? new Map()));
  protected readonly kind = computed(() => dayKind(this.date(), this.today(), this.entries(), this.year()));
  protected readonly grades = computed(() => byGrade(this.entries()));
  protected readonly school = computed(() => tally(this.entries()));
  /** Las cifras a la vista: las del grado elegido o las de todo el colegio. */
  protected readonly total = computed(() => this.grades().find(group => group.grade === this.grade()) ?? this.school());

  protected readonly views = computed(() => {
    const { total, onTime, late, absent } = this.total();
    return [
      { id: '', label: 'Todos', count: total },
      { id: 'absent', label: 'Sin ingreso', count: absent, alert: true },
      { id: 'late', label: 'Tardanza', count: late },
      { id: 'present', label: 'A tiempo', count: onTime },
    ];
  });

  protected readonly groups = computed(() => {
    const status = FILTERS[this.view()];
    return byGrade(this.entries().filter(entry =>
      (!status || entry.status === status)
      && (!this.grade() || entry.grade === this.grade())
      && matchesWords(this.query(), entry.name.firstName, entry.name.lastName, entry.code),
    ));
  });

  protected readonly showContacts = computed(() => this.view() === 'absent');

  protected readonly whyEmpty = computed(() => {
    const year = this.year();
    switch (this.kind()) {
      case 'nobody': return 'No hay alumnos matriculados este año.';
      case 'outside': return `Fuera del año escolar. El de ${year!.name} va del ${dayAndMonth(year!.startDate)} al ${dayAndMonth(year!.endDate)}.`;
      case 'weekend': return 'Fin de semana. Nadie pasó su carnet.';
      case 'waiting': return `Todavía nadie ha pasado su carnet hoy. El ingreso es tardanza desde las ${this.cutoff()}.`;
      case 'unused': return 'Nadie pasó su carnet este día. Puede haber sido feriado, o no se usó el lector.';
      default: return '';
    }
  });

  constructor() {
    keepFilters({ filter: this.view, grado: this.grade, buscar: this.query, fecha: this.chosenDate });
    if (!/^\d{4}-\d\d-\d\d$/.test(this.chosenDate()) || this.chosenDate() >= this.today()) this.chosenDate.set('');

    // Hoy se actualiza solo, mientras la pestaña está a la vista. Al cambiar de día, manda el último pedido.
    merge(this.wanted, interval(REFRESH_MS).pipe(filter(() => this.isToday() && !document.hidden))).pipe(
      switchMap(() => this.admin.getCampusAttendance(this.chosenDate() || undefined).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(day => {
      this.stale.set(!day);
      if (!day) {
        if (this.state() === 'loading') this.state.set('failed');
        return;
      }
      if (!this.chosenDate()) this.today.set(day.date);
      this.day.set(day);
      this.state.set('ready');
    });
  }

  ngOnInit() {
    this.load();
    // Sin ellos la lista sirve igual: solo faltan los teléfonos y saber si el día cae fuera del año escolar.
    this.admin.getAllParents().pipe(map(({ data }) => contactsOf(data)), catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe(contacts => this.contacts.set(contacts));
    this.admin.getAcademicYears().pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe(years => this.years.set(years));
  }

  protected load() {
    this.state.set('loading');
    this.refresh();
  }

  protected refresh() {
    this.wanted.next();
  }

  protected clearFilters() {
    this.view.set('');
    this.grade.set('');
    this.query.set('');
  }

  protected chooseDate(date: string) {
    if (!date || date === this.date() || date > this.today()) return;
    this.chosenDate.set(date === this.today() ? '' : date);
    this.load();
  }

  protected moveDay(days: number) {
    this.chooseDate(addDays(this.date(), days));
  }

  protected download() {
    const rows = this.groups().flatMap(group => group.entries);
    downloadCsv(`asistencia-${this.date()}`, ['Alumno', 'Grado', 'Código', 'Asistencia', 'Hora', 'Apoderado', 'Celular'], rows.map(entry => [
      `${entry.name.lastName}, ${entry.name.firstName}`.replace(/, $/, ''), gradeName(entry.grade), entry.code, STATUS[entry.status].label, entry.time,
      entry.contact?.name ?? '', entry.contact?.phone ?? '',
    ]));
  }
}
