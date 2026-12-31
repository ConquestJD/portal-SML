import { Location } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AdminService, ParentItem, StudentItem } from '../../../services/admin.service';
import {
  AdminAccountComponent, Load, Notice, PEOPLE_SHARED, byLastName, dayAndMonth, formatMoney, fullName, initials, limaToday,
  matchesWords, personName, plural, relationshipLabel, rememberTab, serverMessage, takeNotice,
} from '../_shared';

interface RawChild {
  studentId?: string;
  isPrimary?: boolean;
  student?: {
    id?: string;
    studentCode?: string;
    grade?: string | null;
    user?: { firstName?: string; lastName?: string } | null;
    enrollments?: { section?: { name?: string; grade?: string } | null }[];
  } | null;
}

interface RawPayment {
  id: string;
  studentId?: string | null;
  amount?: number;
  description?: string | null;
  status?: string;
  dueDate?: string | null;
  paidAt?: string | null;
}

interface Child {
  id: string;
  name: string;
  initials: string;
  place: string;
  code: string;
  isPrimary: boolean;
}

@Component({
  selector: 'app-detalle-padre',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminAccountComponent, ...PEOPLE_SHARED],
  templateUrl: './detalle-padre.component.html',
  styleUrl: './detalle-padre.component.css',
})
export class DetallePadreComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly admin = inject(AdminService);
  private parentId = '';

  protected readonly tabs = [{ id: 'ficha', label: 'Ficha' }, { id: 'pagos', label: 'Pagos' }];
  protected readonly tab = signal('ficha');
  protected readonly parent = signal<ParentItem | null>(null);
  protected readonly failed = signal(false);
  protected readonly notice = signal<Notice | null>(takeNotice());

  protected readonly plural = plural;
  protected readonly money = formatMoney;
  private readonly name = computed(() => personName(this.parent()));
  protected readonly fullName = computed(() => fullName(this.name()));
  protected readonly initials = computed(() => this.parent() ? initials(this.name()) : '');
  protected readonly relationship = computed(() => relationshipLabel(this.parent()?.relationship));

  ngOnInit() {
    this.parentId = this.route.snapshot.paramMap.get('id') ?? '';
    this.loadParent();
    this.loadChildren();
    this.setTab(this.route.snapshot.queryParamMap.get('tab') ?? 'ficha');
  }

  protected loadParent() {
    this.failed.set(false);
    this.admin.getParent(this.parentId).subscribe({
      next: parent => this.parent.set(parent),
      error: () => this.failed.set(true),
    });
  }

  protected setTab(id: string) {
    const tab = this.tabs.some(t => t.id === id) ? id : 'ficha';
    this.tab.set(tab);
    rememberTab(this.location, tab, 'ficha');
    if (tab === 'pagos') this.loadPayments();
  }

  // ── Hijos ───────────────────────────────────────────────────────────────────

  protected readonly children = signal<Child[]>([]);
  protected readonly childrenState = signal<Load>('loading');

  protected loadChildren() {
    this.admin.getParentChildren(this.parentId).subscribe({
      next: data => {
        this.children.set((data as RawChild[]).map(toChild));
        this.childrenState.set('ready');
      },
      error: () => this.childrenState.set('failed'),
    });
  }

  protected unlink(child: Child) {
    if (!confirm(`¿Quitar a ${child.name} de los hijos de ${this.fullName()}? Ya no podrá ver su información en el portal.`)) return;
    this.notice.set(null);
    this.admin.unlinkParent(child.id, this.parentId).subscribe({
      next: () => this.loadChildren(),
      error: err => this.notice.set({ text: serverMessage(err) || `No se pudo quitar a ${child.name}. Vuelve a intentarlo.`, error: true }),
    });
  }

  // ── Vincular hijos ──────────────────────────────────────────────────────────

  protected readonly linking = signal(false);
  protected readonly studentsState = signal<Load>('loading');
  protected readonly studentQuery = signal('');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly asPrimary = signal(false);
  protected readonly saving = signal(false);
  protected readonly linkError = signal('');
  private readonly students = signal<StudentItem[]>([]);

  protected readonly studentOptions = computed(() => {
    const linked = new Set(this.children().map(child => child.id));
    return this.students()
      .filter(student => !linked.has(student.id))
      .map(student => ({ id: student.id, name: personName(student), grade: student.grade ?? '', dni: student.dni ?? '', code: student.code ?? '' }))
      .filter(student => matchesWords(this.studentQuery(), fullName(student.name), student.dni, student.code, student.grade))
      .sort((a, b) => byLastName(a.name, b.name));
  });

  protected openLink() {
    this.studentQuery.set('');
    this.selected.set(new Set());
    this.asPrimary.set(false);
    this.linkError.set('');
    this.studentsState.set('loading');
    this.linking.set(true);
    this.admin.getAllStudents().subscribe({
      next: ({ data }) => {
        this.students.set(data);
        this.studentsState.set('ready');
      },
      error: () => this.studentsState.set('failed'),
    });
  }

  protected toggleStudent(id: string) {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  protected linkSelected() {
    const ids = [...this.selected()];
    if (!ids.length) return this.linkError.set('Elige al menos a un estudiante.');
    this.linkError.set('');
    this.saving.set(true);
    forkJoin(ids.map(id => this.admin.linkParent(id, this.parentId, this.asPrimary()).pipe(
      map(() => ''),
      catchError(() => of(id)),
    ))).subscribe(results => {
      const failed = results.filter(Boolean);
      this.saving.set(false);
      this.selected.set(new Set(failed));
      if (failed.length) {
        this.linkError.set(failed.length === ids.length
          ? 'No se pudo vincular. Vuelve a intentarlo.'
          : `Se vincularon ${ids.length - failed.length} de ${ids.length}. Los que faltan siguen marcados: vuelve a intentarlo.`);
      } else {
        this.linking.set(false);
      }
      if (failed.length < ids.length) this.loadChildren();
    });
  }

  // ── Pagos ───────────────────────────────────────────────────────────────────

  private readonly payments = signal<RawPayment[]>([]);
  protected readonly paymentsState = signal<Load>('loading');

  /** Los pagos a nombre de este apoderado, separados por hijo. */
  protected readonly paymentGroups = computed(() => {
    const children = this.children();
    const known = new Set(children.map(child => child.id));
    const others = this.payments().filter(payment => !known.has(payment.studentId ?? ''));
    const groups = children.map(child => ({
      id: child.id, title: child.name, payments: this.payments().filter(payment => payment.studentId === child.id),
    }));
    if (others.length) groups.push({ id: '', title: 'Otros pagos', payments: others });
    return groups.map(({ id, title, payments }) => {
      const overdue = payments.filter(payment => payment.status === 'OVERDUE');
      return {
        id, title,
        overdue: overdue.reduce((sum, payment) => sum + (payment.amount ?? 0), 0),
        overdueCount: overdue.length,
        rows: payments
          .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
          .map(payment => ({
            id: payment.id, concept: payment.description || 'Pago', amount: payment.amount ?? 0,
            due: payment.dueDate ? dayAndMonth(payment.dueDate) : '', late: payment.status === 'OVERDUE', paid: payment.status === 'PAID', state: paymentState(payment),
          })),
      };
    });
  });

  protected loadPayments() {
    this.admin.getParentPayments(this.parentId).subscribe({
      next: data => {
        this.payments.set(data as RawPayment[]);
        this.paymentsState.set('ready');
      },
      error: () => this.paymentsState.set('failed'),
    });
  }
}

function toChild(link: RawChild): Child {
  const student = link.student;
  const section = student?.enrollments?.[0]?.section;
  const name = personName(student as Parameters<typeof personName>[0]);
  return {
    id: student?.id ?? link.studentId ?? '',
    name: fullName(name) || student?.studentCode || 'Sin nombre',
    initials: initials(name),
    place: [section?.grade ?? student?.grade, section?.name].filter(Boolean).join(' '),
    code: student?.studentCode ?? '',
    isPrimary: !!link.isPrimary,
  };
}

function paymentState({ status, paidAt, dueDate }: RawPayment): string {
  switch (status) {
    case 'PAID': return paidAt ? `Pagado el ${dayAndMonth(limaToday(new Date(paidAt)))}` : 'Pagado';
    case 'OVERDUE': return 'En retraso';
    case 'CANCELLED': return 'Omitido';
    default: return dueDate ? 'Por vencer' : 'Pendiente';
  }
}
