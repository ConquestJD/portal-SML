import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AcademicYearItem, AdminService } from '../../../services/admin.service';
import { SubjectCatalogService } from '../../../shared/data/subject-catalog.service';
import { Load, Notice, PEOPLE_SHARED, formatMoney, keepFilters } from '../_shared';
import { AnioAcademicoComponent } from '../anio-academico/anio-academico.component';
import { yearsAround } from './configuracion.data';
import { MateriasComponent } from './materias.component';
import { PensionComponent } from './pension.component';

/** Lo que se decide una vez para todo el colegio. Cada pestaña ya dice el valor vigente. */
@Component({
  selector: 'app-configuracion-admin',
  standalone: true,
  imports: [AnioAcademicoComponent, PensionComponent, MateriasComponent, ...PEOPLE_SHARED],
  templateUrl: './configuracion-admin.component.html',
  styleUrl: './configuracion-admin.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfiguracionAdminComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly catalog = inject(SubjectCatalogService);
  protected readonly subjects = viewChild(MateriasComponent);

  protected readonly state = signal<Load>('loading');
  protected readonly years = signal<AcademicYearItem[]>([]);
  protected readonly amount = signal(0);
  protected readonly notice = signal<Notice | null>(null);

  /** Vacío es el año escolar, la primera pestaña. */
  protected readonly view = signal('');
  protected readonly views = computed(() => {
    const year = yearsAround(this.years()).active?.name;
    return [
      { id: '', count: year ?? 'Ninguno', label: 'Año escolar', alert: !year },
      { id: 'pension', count: `S/\u00a0${formatMoney(this.amount())}`, label: 'Pensión mensual', alert: false },
      { id: 'materias', count: this.catalog.subjects().length, label: 'Materias', alert: false },
    ];
  });

  constructor() {
    keepFilters({ vista: this.view });
    if (!this.views().some(({ id }) => id === this.view())) this.view.set('');
  }

  ngOnInit() {
    this.load();
  }

  /** Sin los valores guardados no se muestra nada: guardar encima de unos supuestos los borraría. */
  protected load() {
    this.state.set('loading');
    forkJoin({ years: this.admin.getAcademicYears(), settings: this.admin.getSettings() }).subscribe({
      next: ({ years, settings }) => {
        this.years.set(years ?? []);
        this.amount.set(settings.monthlyTuitionAmount);
        this.catalog.hydrate(settings.subjects);
        this.state.set('ready');
      },
      error: () => this.state.set('failed'),
    });
  }

  protected yearChanged(text: string) {
    this.notice.set({ text });
    this.admin.getAcademicYears().subscribe({
      next: years => this.years.set(years ?? []),
      error: () => this.state.set('failed'),
    });
  }

  protected feeChanged({ amount, text }: { amount: number; text: string }) {
    this.amount.set(amount);
    this.notice.set({ text });
  }
}
