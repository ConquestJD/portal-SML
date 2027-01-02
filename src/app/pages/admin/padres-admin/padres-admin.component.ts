import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService, ParentItem } from '../../../services/admin.service';
import {
  AdminRecordCardComponent, Notice, PEOPLE_SHARED, PersonName, byLastName, compareGrades, fullName, initials, keepFilters,
  matchesWords, personName, pickRow, plural, takeNotice,
} from '../_shared';

type View = '' | 'sin-hijos' | 'sin-acceso';

interface Child {
  id: string;
  name: string;
  initials: string;
  grade: string;
}

interface Row {
  id: string;
  name: PersonName;
  relationship: string;
  email: string;
  phone: string;
  children: Child[];
  /** Vacío si la cuenta puede entrar al portal. */
  blocked: string;
  item: ParentItem;
}

const VIEWS: { id: View; label: string; has: (row: Row) => boolean; alert?: boolean }[] = [
  { id: '', label: 'Todos', has: () => true },
  { id: 'sin-hijos', label: 'Sin hijos vinculados', has: row => !row.children.length, alert: true },
  { id: 'sin-acceso', label: 'Sin acceso al portal', has: row => !!row.blocked },
];

@Component({
  selector: 'app-padres-admin',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminRecordCardComponent, ...PEOPLE_SHARED],
  templateUrl: './padres-admin.component.html',
  styleUrl: './padres-admin.component.css',
})
export class PadresAdminComponent implements OnInit {
  private readonly admin = inject(AdminService);

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private readonly parents = signal<ParentItem[]>([]);

  protected readonly query = signal('');
  protected readonly grade = signal('');
  protected readonly view = signal('');

  protected readonly plural = plural;
  protected readonly fullName = fullName;
  protected readonly initials = initials;

  private readonly rows = computed(() => this.parents().map(toRow).sort((a, b) => byLastName(a.name, b.name)));
  protected readonly total = computed(() => this.rows().length);

  protected readonly grades = computed(() =>
    [...new Set(this.rows().flatMap(row => row.children.map(child => child.grade)))].filter(Boolean).sort(compareGrades));

  private readonly matching = computed(() => this.rows().filter(row =>
    (!this.grade() || row.children.some(child => child.grade === this.grade()))
    && matchesWords(this.query(), fullName(row.name), row.relationship, row.email, row.phone, row.item.dni,
      ...row.children.map(child => child.name))));

  protected readonly views = computed(() => VIEWS
    .filter(view => !view.id || view.id === this.view() || this.rows().some(view.has))
    .map(({ id, label, has, alert }) => ({ id, label, alert, count: this.matching().filter(has).length })));

  protected readonly shown = computed(() => {
    const view = VIEWS.find(v => v.id === this.view()) ?? VIEWS[0];
    return this.matching().filter(view.has);
  });

  protected readonly picked = pickRow(this.shown);

  protected readonly filtering = computed(() => !!this.query().trim() || !!this.grade() || !!this.view());

  protected readonly notice = signal<Notice | null>(takeNotice());

  constructor() {
    keepFilters({ buscar: this.query, grado: this.grade, vista: this.view });
  }

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    this.admin.getAllParents().subscribe({
      next: ({ data }) => {
        this.parents.set(data);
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
}

/** La lista ya trae los hijos de cada apoderado: no hace falta pedirlos uno por uno. */
function toRow(item: ParentItem): Row {
  const linked = (item as { children?: unknown }).children;
  const children = (Array.isArray(linked) ? linked : []) as {
    student?: { id?: string; grade?: string; user?: { firstName?: string; lastName?: string } };
  }[];
  const status = (item.user?.status || item.status || '').toUpperCase();
  return {
    id: item.id,
    name: personName(item),
    relationship: item.relationship?.trim() || 'Apoderado',
    email: item.email ?? '',
    phone: item.phone ?? '',
    children: children.map(({ student }) => ({
      id: student?.id ?? '', name: fullName(personName(student)), initials: initials(personName(student)), grade: student?.grade ?? '',
    })),
    blocked: status === 'SUSPENDED' ? 'Cuenta suspendida' : status === 'INACTIVE' ? 'Cuenta inactiva' : '',
    item,
  };
}
