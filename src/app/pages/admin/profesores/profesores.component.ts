import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService, TeacherItem } from '../../../services/admin.service';
import {
  AdminRecordCardComponent, Notice, PEOPLE_SHARED, PersonName, byLastName, fullName, initials, keepFilters, listGrades,
  matchesWords, personName, pickRow, plural, serverMessage, takeNotice,
} from '../_shared';

type View = '' | 'sin-cursos' | 'suspendidos';

interface Row {
  id: string;
  userId: string;
  name: PersonName;
  email: string;
  phone: string;
  /** Un renglón por curso: "Matemática" y los grados donde lo dicta. */
  courses: { name: string; grades: string }[];
  suspended: boolean;
  item: TeacherItem;
}

const VIEWS: { id: View; label: string; has: (row: Row) => boolean; alert?: boolean }[] = [
  { id: '', label: 'Todos', has: () => true },
  { id: 'sin-cursos', label: 'Sin cursos', has: row => !row.courses.length, alert: true },
  { id: 'suspendidos', label: 'Cuenta suspendida', has: row => row.suspended },
];

@Component({
  selector: 'app-profesores',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminRecordCardComponent, ...PEOPLE_SHARED],
  templateUrl: './profesores.component.html',
  styleUrl: './profesores.component.css',
})
export class ProfesoresComponent implements OnInit {
  private readonly admin = inject(AdminService);

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private readonly teachers = signal<TeacherItem[]>([]);

  protected readonly query = signal('');
  protected readonly view = signal('');

  protected readonly plural = plural;
  protected readonly fullName = fullName;
  protected readonly initials = initials;
  /** Cursos que se escriben en cada fila; todos se ven en la tarjeta. */
  protected readonly listed = 3;

  private readonly rows = computed(() => this.teachers().map(toRow).sort((a, b) => byLastName(a.name, b.name)));
  protected readonly total = computed(() => this.rows().length);

  private readonly matching = computed(() => this.rows().filter(row => matchesWords(
    this.query(), fullName(row.name), row.email, row.phone, row.item.teacherCode,
    ...row.courses.map(course => `${course.name} ${course.grades}`))));

  protected readonly views = computed(() => VIEWS
    .filter(view => !view.id || view.id === this.view() || this.rows().some(view.has))
    .map(({ id, label, has, alert }) => ({ id, label, alert, count: this.matching().filter(has).length })));

  protected readonly shown = computed(() => {
    const view = VIEWS.find(v => v.id === this.view()) ?? VIEWS[0];
    return this.matching().filter(view.has);
  });

  protected readonly picked = pickRow(this.shown);

  protected readonly filtering = computed(() => !!this.query().trim() || !!this.view());

  protected readonly busyId = signal('');
  protected readonly notice = signal<Notice | null>(takeNotice());

  constructor() {
    keepFilters({ buscar: this.query, vista: this.view });
  }

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    this.admin.getAllTeachers().subscribe({
      next: ({ data }) => {
        this.teachers.set(data);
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
    this.view.set('');
  }

  protected toggleAccount(row: Row) {
    const name = fullName(row.name);
    const status = row.suspended ? 'ACTIVE' : 'SUSPENDED';
    if (!confirm(row.suspended
      ? `¿Reactivar la cuenta de ${name}? Podrá volver a entrar al portal.`
      : `¿Suspender la cuenta de ${name}? No podrá entrar al portal. Sus cursos no cambian.`)) return;
    this.notice.set(null);
    this.busyId.set(row.id);
    this.admin.patchUserStatus(row.userId, status).subscribe({
      next: () => {
        this.teachers.update(list => list.map(t => t.id === row.id
          ? { ...t, status: status === 'ACTIVE' ? 'activo' : 'suspendido', user: { ...t.user, status } }
          : t));
        this.done(`La cuenta de ${name} quedó ${status === 'ACTIVE' ? 'activa' : 'suspendida'}.`);
      },
      error: err => this.done(serverMessage(err) || 'No se pudo cambiar la cuenta. Vuelve a intentarlo.', true),
    });
  }

  protected remove(row: Row) {
    const name = fullName(row.name);
    if (!confirm(`¿Eliminar la cuenta de ${name}? Dejará de aparecer en la lista, se quitarán sus cursos y no podrá entrar al portal.`)) return;
    this.notice.set(null);
    this.busyId.set(row.id);
    this.admin.deleteTeacher(row.id).subscribe({
      next: () => {
        this.teachers.update(list => list.filter(t => t.id !== row.id));
        this.done(`Se eliminó la cuenta de ${name}.`);
      },
      error: err => this.done(serverMessage(err) || `No se pudo eliminar la cuenta de ${name}. Vuelve a intentarlo.`, true),
    });
  }

  private done(text: string, error = false) {
    this.busyId.set('');
    this.notice.set({ text, error });
  }
}

function toRow(item: TeacherItem): Row {
  const courses = new Map<string, Set<string>>();
  for (const { course, section } of item.assignments ?? []) {
    const name = course?.name ?? '';
    const grades = courses.get(name) ?? new Set<string>();
    grades.add(section?.grade ?? course?.grade ?? '');
    courses.set(name, grades);
  }
  return {
    id: item.id,
    userId: item.user?.id ?? '',
    name: personName(item),
    email: item.email ?? '',
    phone: item.phone ?? '',
    courses: [...courses]
      .map(([name, grades]) => ({ name, grades: listGrades(grades) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    suspended: item.status === 'suspendido',
    item,
  };
}
