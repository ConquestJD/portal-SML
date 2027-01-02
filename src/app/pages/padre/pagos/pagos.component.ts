import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FileDownloadService } from '../../../services/file-download.service';
import { ParentService, Child, ParentPayment } from '../../../services/parent.service';
import { gradeWithLevel } from '../../../shared/utils/grade-label';
import { tileDay, tileMonth } from '../../../shared/utils/date-tile';

export type PaymentStatusVm = 'completado' | 'pendiente' | 'proximo' | 'vencido';

export interface PaymentRowVm {
  id: string;
  concept: string;
  description: string;
  amount: number;
  status: PaymentStatusVm;
  dueDate: string | null;
  paymentDate: string | null;
  receiptNumber: string;
}

@Component({
  selector: 'app-pagos',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pagos.component.html',
  styleUrl: './pagos.component.css',
})
export class PagosComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  readonly isLoading = this.loading;
  selectedChildId = signal('');
  filterStatus = signal<'todos' | PaymentStatusVm>('todos');
  children = signal<Child[]>([]);
  payments = signal<ParentPayment[]>([]);

  readonly tileDay = tileDay;
  readonly tileMonth = tileMonth;

  /** Un pago anulado no se debe: no aparece ni suma */
  paymentRows = computed(() =>
    this.payments()
      .filter((p) => String(p.status).toUpperCase() !== 'CANCELLED')
      .map((p) => this.mapPayment(p)),
  );

  filteredPayments = computed(() => {
    let rows = this.paymentRows();
    const st = this.filterStatus();
    if (st !== 'todos') rows = rows.filter((r) => r.status === st);
    const rank: Record<PaymentStatusVm, number> = {
      vencido: 0,
      pendiente: 1,
      proximo: 2,
      completado: 3,
    };
    return [...rows].sort((a, b) => {
      const byStatus = rank[a.status] - rank[b.status];
      if (byStatus) return byStatus;
      return this.dueMs(a.dueDate) - this.dueMs(b.dueDate);
    });
  });

  summary = computed(() => {
    const rows = this.paymentRows();
    const sum = (status: PaymentStatusVm) =>
      rows.filter((r) => r.status === status).reduce((acc, r) => acc + r.amount, 0);
    const count = (status: PaymentStatusVm) => rows.filter((r) => r.status === status).length;
    return {
      completado: sum('completado'),
      pendiente: sum('pendiente'),
      proximo: sum('proximo'),
      vencido: sum('vencido'),
      completadosCount: count('completado'),
      pendientesCount: count('pendiente'),
      proximosCount: count('proximo'),
      vencidosCount: count('vencido'),
    };
  });

  /** «Próximo» casi nunca llega del servidor: solo se ofrece cuando hay alguno */
  statusTabs = computed(() => {
    const s = this.summary();
    const tabs: { id: 'todos' | PaymentStatusVm; label: string; count: number }[] = [
      { id: 'todos', label: 'Todos', count: this.paymentRows().length },
      { id: 'vencido', label: 'Vencidos', count: s.vencidosCount },
      { id: 'pendiente', label: 'Por vencer', count: s.pendientesCount },
      { id: 'proximo', label: 'Próximos', count: s.proximosCount },
      { id: 'completado', label: 'Pagados', count: s.completadosCount },
    ];
    return tabs.filter((t) => t.id !== 'proximo' || t.count > 0);
  });

  constructor(private parentService: ParentService, private downloads: FileDownloadService) {}

  ngOnInit() {
    this.parentService.getChildren().subscribe({
      next: (data) => {
        this.children.set(data);
        if (data.length) {
          this.selectedChildId.set(data[0].id);
          this.loadPayments(data[0].id);
        } else {
          this.loading.set(false);
        }
      },
      error: () => {
        this.error.set('Error al cargar hijos');
        this.loading.set(false);
      },
    });
  }

  selectChild(id: string) {
    this.selectedChildId.set(id);
    this.loadPayments(id);
  }

  loadPayments(childId: string) {
    this.loading.set(true);
    this.error.set('');
    this.parentService.getPayments(childId).subscribe({
      next: (data) => {
        this.payments.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Error al cargar pagos');
        this.payments.set([]);
        this.loading.set(false);
      },
    });
  }

  downloadReceipt(payment: PaymentRowVm) {
    const childId = this.selectedChildId();
    if (!childId) return;
    this.error.set('');
    const name = `recibo ${payment.concept || payment.description}`;
    this.downloads.save(this.parentService.getReceiptUrl(childId, payment.id), name).subscribe({
      error: (err: Error) => this.error.set(err.message),
    });
  }

  getChildName(c: Child): string {
    return `${c.user.firstName} ${c.user.lastName}`;
  }

  getChildGrade(c: Child): string {
    const grade = c.grade ?? c.enrollments?.[0]?.section?.grade ?? '';
    const level = c.level ?? c.enrollments?.[0]?.section?.level ?? '';
    return gradeWithLevel(grade, level);
  }

  childPhoto(c: Child): string | null {
    return c.photo || c.user?.avatarUrl || null;
  }

  getChildInitial(c: Child): string {
    return ((c.user?.firstName?.charAt(0) ?? '') + (c.user?.lastName?.charAt(0) ?? '')).toUpperCase() || '?';
  }

  /** Qué pasa con este pago y cuándo, en una frase */
  whenLabel(payment: PaymentRowVm): string {
    if (payment.status === 'completado') {
      const paid = this.asDate(payment.paymentDate);
      return paid ? `Pagado el ${this.longDay(paid)}` : 'Pagado';
    }
    const due = this.asDate(payment.dueDate);
    if (!due) return 'Sin fecha de vencimiento';
    return `${payment.status === 'vencido' ? 'Venció' : 'Vence'} el ${this.longDay(due)}`;
  }

  private longDay(d: Date): string {
    // «septiembre», como lo escribe el servidor en el nombre de la pensión
    return d.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }).replace('setiembre', 'septiembre');
  }

  getCategoryLabel(category: string): string {
    const map: Record<string, string> = {
      matricula: 'Matrícula',
      mensualidad: 'Mensualidad',
      pension: 'Pensión',
      materiales: 'Materiales',
      actividades: 'Actividades',
      otros: 'Otros',
    };
    return map[category] ?? category;
  }

  private dueMs(raw: string | null): number {
    const d = this.asDate(raw);
    return d ? d.getTime() : Number.POSITIVE_INFINITY;
  }

  private asDate(raw: string | Date | null): Date | null {
    if (!raw) return null;
    const d = raw instanceof Date ? raw : new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  private mapPayment(p: ParentPayment): PaymentRowVm {
    const raw = p as unknown as Record<string, unknown>;
    const status = this.normalizeStatus(String(p.status ?? ''));
    const category = String(p.category ?? 'otros').toLowerCase();
    // El servidor guarda el nombre del pago en `description` y la fecha en `paidAt`
    const concept = String(p.concept ?? '').trim();
    const description = String(p.description ?? '').trim();
    return {
      id: String(p.id),
      concept: concept || description || this.getCategoryLabel(category),
      description: concept ? description : '',
      amount: Number(p.amount) || 0,
      status,
      dueDate: p.dueDate?.slice(0, 10) ?? null,
      paymentDate: (raw['paymentDate'] as string) ?? (raw['paidAt'] as string) ?? null,
      receiptNumber: String(raw['receiptNumber'] ?? raw['receiptUrl'] ?? ''),
    };
  }

  private normalizeStatus(raw: string): PaymentStatusVm {
    const s = raw.toUpperCase();
    if (s === 'PAID' || s === 'COMPLETED' || s === 'COMPLETADO') return 'completado';
    if (s === 'OVERDUE' || s === 'VENCIDO') return 'vencido';
    if (s === 'UPCOMING' || s === 'PROXIMO' || s === 'SCHEDULED') return 'proximo';
    return 'pendiente';
  }
}
