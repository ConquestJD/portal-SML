import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { AcademicYearItem, AdminService } from '../../../services/admin.service';
import { AdminIconComponent, Load, formatMoney, plural, serverMessage } from '../_shared';
import { Fees, feesOf, monthsOf, parseAmount, yearsAround } from './configuracion.data';

/** Pensión mensual: el monto vigente y qué cuotas cambian al subirlo o bajarlo. */
@Component({
  selector: 'app-pension',
  standalone: true,
  imports: [FormsModule, AdminIconComponent],
  templateUrl: './pension.component.html',
  styleUrl: './pension.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PensionComponent implements OnInit {
  private readonly admin = inject(AdminService);

  readonly amount = input.required<number>();
  readonly years = input.required<AcademicYearItem[]>();
  readonly changed = output<{ amount: number; text: string }>();

  protected readonly money = (amount: number) => `S/\u00a0${formatMoney(amount)}`;
  protected readonly quotas = (count: number) => count === 1 ? '1 cuota' : `${formatMoney(count)} cuotas`;

  /** "10 cuotas en 2026, de marzo a diciembre" */
  protected readonly calendar = computed(() => {
    const year = yearsAround(this.years()).active;
    const months = year ? monthsOf(year) : [];
    if (!year || !months.length) return '';
    return `${plural(months.length, 'cuota', 'cuotas')} en ${year.name}, de ${months[0].name} a ${months[months.length - 1].name}`;
  });
  protected readonly months = computed(() => {
    const year = yearsAround(this.years()).active;
    return year ? monthsOf(year).length : 0;
  });

  // ── Cuotas que cambian ──────────────────────────────────────────────────────

  protected readonly fees = signal<Fees>({ open: 0, openTotal: 0, paid: 0 });
  protected readonly feesState = signal<Load>('loading');

  protected loadFees() {
    this.feesState.set('loading');
    // El servidor cambia las cuotas por cobrar de todos los años, no solo las del activo
    const years = this.years().filter(year => year._count?.enrollments !== 0);
    const reports = years.length ? forkJoin(years.map(year => this.admin.getReport('payments', { academicYearId: year.id }))) : of([]);
    reports.subscribe({
      next: list => {
        this.fees.set(feesOf(list));
        this.feesState.set('ready');
      },
      error: () => this.feesState.set('failed'),
    });
  }

  ngOnInit() {
    this.loadFees();
  }

  // ── Monto nuevo ─────────────────────────────────────────────────────────────

  protected readonly draft = signal('');
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  /** El monto escrito, si es válido y distinto del vigente. */
  protected readonly next = computed(() => {
    const amount = parseAmount(this.draft());
    return amount === this.amount() ? null : amount;
  });
  protected readonly difference = computed(() => {
    const change = (this.next() ?? this.amount()) - this.amount();
    if (!change) return '';
    const size = Math.abs(change);
    const each = `${this.money(size)} ${change > 0 ? 'más' : 'menos'} al mes`;
    return this.months() ? `${each}, ${this.money(size * this.months())} al año` : each;
  });

  protected write(value: string) {
    this.error.set('');
    this.draft.set(value);
  }

  protected save() {
    if (this.saving()) return;
    const amount = this.next();
    if (!amount) {
      this.error.set(parseAmount(this.draft()) ? 'Ese ya es el monto actual.' : 'Escribe un monto en soles, desde S/ 1.');
      return;
    }
    const open = this.feesState() === 'ready' ? this.fees().open : null;
    const effect = open === null ? 'Las cuotas por cobrar pasan al monto nuevo.'
      : open ? `${open === 1 ? 'La cuota por cobrar pasa' : `Las ${this.quotas(open)} por cobrar pasan`} a ${this.money(amount)}.` : '';
    if (!confirm(`¿Cambiar la pensión de ${this.money(this.amount())} a ${this.money(amount)}? ${effect} Las familias lo verán en su portal.`.replace('  ', ' '))) return;

    this.saving.set(true);
    this.admin.updateSettings({ monthlyTuitionAmount: amount, applyToPending: true }).subscribe({
      next: ({ monthlyTuitionAmount, updatedPending }) => {
        this.saving.set(false);
        this.draft.set('');
        const count = updatedPending ? ` Cambiaron ${plural(updatedPending, 'cuota', 'cuotas')} por cobrar.` : '';
        this.changed.emit({ amount: monthlyTuitionAmount, text: `La pensión es ahora de ${this.money(monthlyTuitionAmount)}.${count}` });
        this.loadFees();
      },
      error: err => {
        this.saving.set(false);
        this.error.set(serverMessage(err) || 'No se pudo cambiar la pensión. Vuelve a intentarlo.');
      },
    });
  }
}
