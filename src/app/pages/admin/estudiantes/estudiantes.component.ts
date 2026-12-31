import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService, StudentItem, activeAcademicYear } from '../../../services/admin.service';
import { gradeLevel } from '../../../shared/utils/grade-progression';
import {
  AdminMonthsComponent, AdminRecordCardComponent, Notice, PEOPLE_SHARED, PersonName, ageOn, byLastName, compareGrades,
  fullName, initials, keepFilters, longDate, matchesWords, personName, pickRow, plural, serverMessage, takeNotice,
} from '../_shared';

type View = '' | 'retraso' | 'al-dia' | 'sin-matricula' | 'retirados' | 'suspendidos';

interface Row {
  id: string;
  name: PersonName;
  code: string;
  dni: string;
  grade: string;
  enrolled: boolean;
  withdrawn: boolean;
  suspended: boolean;
  overdue: number;
  overdueMonths: string;
  born: string;
  item: StudentItem;
}

const NO_GRADE = 'Sin matrícula';

/** Qué alumnos entran en cada vista. */
const VIEWS: { id: View; label: string; has: (row: Row) => boolean; alert?: boolean }[] = [
  { id: '', label: 'Todos', has: () => true },
  { id: 'retraso', label: 'Pensiones en retraso', has: row => row.overdue > 0, alert: true },
  { id: 'al-dia', label: 'Pensiones al día', has: row => row.enrolled && !row.overdue },
  { id: 'sin-matricula', label: 'Sin matrícula', has: row => !row.enrolled && !row.withdrawn, alert: true },
  { id: 'retirados', label: 'Retirados', has: row => row.withdrawn },
  { id: 'suspendidos', label: 'Cuenta suspendida', has: row => row.suspended },
];

@Component({
  selector: 'app-estudiantes',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminMonthsComponent, AdminRecordCardComponent, ...PEOPLE_SHARED],
  templateUrl: './estudiantes.component.html',
  styleUrl: './estudiantes.component.css',
})
export class EstudiantesComponent implements OnInit {
  private readonly admin = inject(AdminService);

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly yearName = signal('');
  private readonly students = signal<StudentItem[]>([]);

  protected readonly query = signal('');
  protected readonly grade = signal('');
  protected readonly view = signal('');

  protected readonly plural = plural;
  protected readonly fullName = fullName;
  protected readonly initials = initials;

  private readonly rows = computed(() => this.students().map(toRow).sort((a, b) => byLastName(a.name, b.name)));
  protected readonly total = computed(() => this.rows().length);
  protected readonly enrolled = computed(() => this.rows().filter(row => row.enrolled).length);

  /** Grados con alumnos, por nivel. Elegir el nivel muestra todos sus grados. */
  protected readonly levels = computed(() => {
    const grades = [...new Set(this.rows().map(row => row.grade))].filter(g => g !== NO_GRADE).sort(compareGrades);
    return ['Inicial', 'Primaria', 'Secundaria']
      .map(name => ({ name, grades: grades.filter(grade => gradeLevel(grade) === name) }))
      .filter(level => level.grades.length);
  });

  /** Lo que coincide con la búsqueda y el grado; las vistas cuentan sobre esto. */
  private readonly matching = computed(() => {
    const grade = this.grade();
    return this.rows().filter(row =>
      (!grade || row.grade === grade || (row.grade !== NO_GRADE && gradeLevel(row.grade) === grade))
      && matchesWords(this.query(), fullName(row.name), row.code, row.dni, row.item.email, row.item.phone));
  });

  protected readonly views = computed(() => VIEWS
    .filter(view => !view.id || view.id === this.view() || this.rows().some(view.has))
    .map(({ id, label, has, alert }) => ({ id, label, alert, count: this.matching().filter(has).length })));

  protected readonly shown = computed(() => {
    const view = VIEWS.find(v => v.id === this.view()) ?? VIEWS[0];
    return this.matching().filter(view.has);
  });

  protected readonly groups = computed(() => {
    const groups = new Map<string, Row[]>();
    for (const row of this.shown()) groups.set(row.grade, [...(groups.get(row.grade) ?? []), row]);
    return [...groups]
      .map(([grade, rows]) => ({ grade, rows, late: rows.filter(row => row.overdue).length }))
      .sort((a, b) => Number(a.grade === NO_GRADE) - Number(b.grade === NO_GRADE) || compareGrades(a.grade, b.grade));
  });

  protected readonly picked = pickRow(() => this.groups().flatMap(group => group.rows));

  protected readonly filtering = computed(() => !!this.query().trim() || !!this.grade() || !!this.view());

  /** Alumno con una acción en curso. */
  protected readonly busyId = signal('');
  protected readonly notice = signal<Notice | null>(takeNotice());
  protected readonly suspending = signal<Row | null>(null);
  protected readonly reason = signal('');
  protected readonly reasonError = signal('');

  constructor() {
    keepFilters({ buscar: this.query, grado: this.grade, vista: this.view });
  }

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    this.admin.getAcademicYears().subscribe({
      next: years => this.loadStudents(activeAcademicYear(years)?.id),
      error: () => this.loadStudents(),
    });
  }

  private loadStudents(academicYearId?: string) {
    this.admin.getAllStudents({ academicYearId }).subscribe({
      next: ({ data, meta }) => {
        this.students.set(data);
        this.yearName.set(meta.academicYear?.name ?? '');
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected clearFilters() {
    this.query.set('');
    this.grade.set('');
    this.view.set('');
  }

  // ── Cuenta del alumno ───────────────────────────────────────────────────────

  protected askSuspend(row: Row) {
    this.reason.set('');
    this.reasonError.set('');
    this.suspending.set(row);
  }

  protected suspend() {
    const row = this.suspending();
    const reason = this.reason().trim();
    if (!row) return;
    if (reason.length < 3) {
      this.reasonError.set('Escribe el motivo.');
      return;
    }
    this.setAccount(row, 'SUSPENDED', reason);
  }

  protected reactivate(row: Row) {
    if (confirm(`¿Reactivar la cuenta de ${fullName(row.name)}? Podrá volver a entrar al portal. La matrícula y las pensiones no cambian.`)) {
      this.setAccount(row, 'ACTIVE');
    }
  }

  private setAccount(row: Row, status: 'ACTIVE' | 'SUSPENDED', reason?: string) {
    this.notice.set(null);
    this.busyId.set(row.id);
    this.admin.patchStudentAccountStatus(row.id, status, reason).subscribe({
      next: updated => {
        this.students.update(list => list.map(s => s.id === row.id ? { ...s, ...updated, tuition: s.tuition } : s));
        this.suspending.set(null);
        this.done(`La cuenta de ${fullName(row.name)} quedó ${status === 'ACTIVE' ? 'activa' : 'suspendida'}.`);
      },
      error: err => {
        const text = serverMessage(err) || 'No se pudo cambiar la cuenta. Vuelve a intentarlo.';
        if (this.suspending()) this.reasonError.set(text);
        this.done(text, true);
      },
    });
  }

  protected remove(row: Row) {
    const name = fullName(row.name);
    if (!confirm(`¿Eliminar a ${name} de la base de datos? Se borrarán su cuenta, matrícula y registros. Esta acción no se puede deshacer.`)) return;
    this.notice.set(null);
    this.busyId.set(row.id);
    this.admin.deleteStudent(row.id).subscribe({
      next: () => {
        this.students.update(list => list.filter(s => s.id !== row.id));
        this.done(`Se eliminó a ${name}.`);
      },
      error: err => this.done(serverMessage(err) || `No se pudo eliminar a ${name}. Vuelve a intentarlo.`, true),
    });
  }

  private done(text: string, error = false) {
    this.busyId.set('');
    this.notice.set({ text, error });
  }
}

function toRow(item: StudentItem): Row {
  const enrolled = item.enrollmentKind === 'active' || item.enrollmentKind === 'late';
  const months = (item.tuition?.overdueMonths ?? []).map(month => month.split(' ')[0].toLowerCase());
  return {
    id: item.id,
    name: personName(item),
    code: item.code || item.username || '',
    dni: item.dni ?? '',
    grade: (item.enrollmentKind !== 'none' && item.grade?.trim()) || NO_GRADE,
    enrolled,
    withdrawn: item.enrollmentKind === 'withdrawn',
    suspended: item.status === 'suspendido',
    overdue: item.tuition?.overdueCount ?? 0,
    overdueMonths: months.join(', '),
    born: item.birthDate ? `${longDate(item.birthDate)} (${plural(ageOn(item.birthDate), 'año', 'años')})` : '',
    item,
  };
}
