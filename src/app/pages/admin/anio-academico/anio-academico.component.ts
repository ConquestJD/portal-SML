import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AcademicPeriod, AcademicYearItem, AdminService, CreateAcademicYearDto, isActiveAcademicYear } from '../../../services/admin.service';
import { AdminDialogComponent, AdminIconComponent, dayAndMonth, limaToday, longDate, plural, serverMessage } from '../_shared';
import { calendarOf, daysBetween, followingYear, yearsAround } from '../configuracion-admin/configuracion.data';

const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Activo', UPCOMING: 'Próximo', CLOSED: 'Cerrado' };

/** Años escolares: el activo con sus bimestres, los pasos para abrir el siguiente y los demás. */
@Component({
  selector: 'app-anio-academico',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminDialogComponent, AdminIconComponent],
  templateUrl: './anio-academico.component.html',
  styleUrl: './anio-academico.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnioAcademicoComponent {
  private readonly admin = inject(AdminService);

  readonly years = input.required<AcademicYearItem[]>();
  /** Se guardó un año: hay que volver a pedirlos, porque activar uno cierra los demás. */
  readonly changed = output<string>();

  protected readonly today = limaToday();
  protected readonly around = computed(() => yearsAround(this.years()));
  protected readonly active = computed(() => this.around().active);
  protected readonly enrolled = computed(() => plural(this.active()?._count?.enrollments ?? 0, 'matrícula', 'matrículas'));

  /** Cuánto falta, o cuándo terminó. */
  protected readonly progress = computed(() => {
    const year = this.active();
    if (!year) return '';
    const toStart = daysBetween(this.today, year.startDate);
    const toEnd = daysBetween(this.today, year.endDate);
    if (toStart > 0) return `Empieza en ${plural(toStart, 'día', 'días')}`;
    if (toEnd < 0) return `Terminó el ${dayAndMonth(year.endDate)}`;
    return toEnd ? `Quedan ${plural(toEnd, 'día', 'días')}` : 'Termina hoy';
  });
  protected readonly running = computed(() => !!this.active() && daysBetween(this.today, this.active()!.endDate) >= 0);

  // ── Bimestres ───────────────────────────────────────────────────────────────

  private readonly periods = signal<AcademicPeriod[]>([]);
  protected readonly calendar = computed(() => {
    const year = this.active();
    return year ? calendarOf(year, this.periods(), this.today) : null;
  });

  // ── Abrir el año siguiente ──────────────────────────────────────────────────

  protected readonly suggested = computed(() => followingYear(this.active() ?? this.others()[0] ?? null, this.today));
  /** Sin año activo: uno ya creado que todavía no termina. */
  protected readonly ready = computed(() => this.others().filter(year => daysBetween(this.today, year.endDate) >= 0).pop() ?? null);
  /** Hasta dos meses después de empezar un año, lo que queda es pasar a los alumnos. */
  protected readonly justOpened = computed(() => {
    const { active, previous, next } = this.around();
    return !!active && !!previous && !next && daysBetween(active.startDate, this.today) < 60;
  });
  /** De qué año a cuál es el cambio que muestran los pasos. */
  protected readonly change = computed(() => {
    const { active, previous, next } = this.around();
    return this.justOpened() ? { from: previous, to: active, name: active!.name } : { from: active, to: next, name: next?.name ?? this.suggested().name };
  });
  protected readonly others = computed(() => this.years()
    .filter(year => year !== this.active())
    .sort((a, b) => b.startDate.localeCompare(a.startDate)));

  // ── Crear o editar ──────────────────────────────────────────────────────────

  readonly showForm = signal(false);
  readonly editId = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly formData = signal<CreateAcademicYearDto>({ name: '', startDate: '', endDate: '', status: 'UPCOMING' });
  private readonly wasActive = computed(() => this.years().some(year => year.id === this.editId() && isActiveAcademicYear(year.status)));
  protected readonly options = computed(() => {
    const others = this.active()?.name;
    return [
      { id: 'UPCOMING', label: 'Próximo', text: others && !this.wasActive() ? `Queda preparado. Las matrículas siguen en ${others}.` : 'Queda preparado, todavía sin matrículas.' },
      { id: 'ACTIVE', label: 'Activo', text: others && !this.wasActive() ? `Es el año en curso. ${others} se cierra.` : 'Es el año en curso: recibe matrículas, asistencia y notas.' },
      { id: 'CLOSED', label: 'Cerrado', text: 'Ya terminó. Se conservan sus notas, asistencias y pagos.' },
    ];
  });

  constructor() {
    effect(() => {
      const year = this.active();
      untracked(() => {
        this.periods.set([]);
        if (!year) return;
        // Sin bimestres la barra del año sigue sirviendo: no hace falta un aviso.
        this.admin.getAcademicYearPeriods(year.id).subscribe({ next: list => this.periods.set(list ?? []), error: () => this.periods.set([]) });
      });
    });
  }

  protected statusLabel = (year: AcademicYearItem) => STATUS_LABELS[year.status?.toUpperCase()] ?? 'Cerrado';
  protected shortDates = (year: AcademicYearItem) => `${dayAndMonth(year.startDate)} al ${dayAndMonth(year.endDate)}`;
  protected dates = (year: AcademicYearItem) => `${dayAndMonth(year.startDate)} al ${longDate(year.endDate)}`;
  protected enrollments = (year: AcademicYearItem) => plural(year._count?.enrollments ?? 0, 'matrícula', 'matrículas');
  protected readonly dayAndMonth = dayAndMonth;

  createNewYear(suggestion?: { name: string; startDate: string; endDate: string }) {
    this.open('', { name: '', startDate: '', endDate: '', ...suggestion, status: this.active() ? 'UPCOMING' : 'ACTIVE' });
  }

  editYear(year: AcademicYearItem) {
    // El campo de fecha solo acepta AAAA-MM-DD; la API manda la fecha con hora.
    this.open(year.id, { name: year.name, startDate: year.startDate.slice(0, 10), endDate: year.endDate.slice(0, 10), status: year.status });
  }

  /** Activa un año ya creado, sin pasar por el formulario. */
  protected activate(year: AcademicYearItem) {
    this.save({ name: year.name, startDate: year.startDate.slice(0, 10), endDate: year.endDate.slice(0, 10), status: 'ACTIVE' }, year.id);
  }

  private open(id: string, data: CreateAcademicYearDto) {
    this.editId.set(id);
    this.formData.set(data);
    this.error.set('');
    this.showForm.set(true);
  }

  cancelForm() {
    this.showForm.set(false);
    this.editId.set('');
    this.error.set('');
  }

  update(field: keyof CreateAcademicYearDto, value: string) {
    this.error.set('');
    this.formData.update(data => ({ ...data, [field]: value }));
  }

  save(data = this.formData(), id = this.editId()) {
    if (this.saving()) return;
    if (!data.name.trim() || !data.startDate || !data.endDate) {
      this.error.set('Completa el nombre y las dos fechas.');
      return;
    }
    if (data.endDate <= data.startDate) {
      this.error.set('El fin tiene que ser después del inicio.');
      return;
    }
    const wasActive = this.years().some(year => year.id === id && isActiveAcademicYear(year.status));
    const active = isActiveAcademicYear(data.status);
    if (active && !wasActive && !confirm(`¿Activar ${data.name}? Los demás años se cerrarán y las matrículas nuevas serán de ${data.name}.`)) return;
    if (wasActive && !active && !confirm('El colegio quedará sin año activo y no se podrán registrar alumnos hasta activar otro. ¿Continuar?')) return;

    this.error.set('');
    this.saving.set(true);
    const request = id ? this.admin.updateAcademicYear(id, data) : this.admin.createAcademicYear(data);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelForm();
        this.changed.emit(active && !wasActive ? `${data.name} es ahora el año activo.` : id ? `Se guardó el año ${data.name}.` : `Se creó el año ${data.name}.`);
      },
      error: err => {
        this.saving.set(false);
        this.error.set(serverMessage(err) || 'No se pudo guardar el año. Vuelve a intentarlo.');
      },
    });
  }
}
