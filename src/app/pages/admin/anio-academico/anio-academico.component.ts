import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AdminService,
  AcademicYearItem,
  AcademicPeriod,
  CreateAcademicYearDto,
} from '../../../services/admin.service';

@Component({
  selector: 'app-anio-academico',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './anio-academico.component.html',
  styleUrl: './anio-academico.component.css'
})
export class AnioAcademicoComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  saving = signal(false);
  showForm = signal(false);
  editId = signal('');

  academicYears = signal<AcademicYearItem[]>([]);
  expandedYearId = signal('');
  periodsLoadingId = signal('');
  periodsByYearId = signal<Record<string, AcademicPeriod[]>>({});

  formData = signal<CreateAcademicYearDto>({
    name: '', startDate: '', endDate: '', status: 'UPCOMING'
  });

  activeYearsCount = computed(() =>
    this.academicYears().filter(y => this.statusKey(y.status) === 'active').length
  );

  constructor(private adminService: AdminService) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.adminService.getAcademicYears().subscribe({
      next: (data) => { this.academicYears.set(data); this.loading.set(false); },
      error: () => { this.error.set('Error al cargar años académicos'); this.loading.set(false); }
    });
  }

  save() {
    if (this.saving()) return;
    const data = this.formData();
    if (!data.name.trim() || !data.startDate || !data.endDate) {
      this.error.set('Completa el nombre y las dos fechas.');
      return;
    }
    const wasActive = this.academicYears().some(y => y.id === this.editId() && this.statusKey(y.status) === 'active');
    const active = this.statusKey(data.status ?? '') === 'active';
    if (active && !wasActive && !confirm(`¿Activar ${data.name}? Los demás años se cerrarán y las matrículas nuevas serán de ${data.name}.`)) return;
    if (wasActive && !active && !confirm('El colegio quedará sin año activo y no se podrán registrar alumnos hasta activar otro. ¿Continuar?')) return;

    this.error.set('');
    this.saving.set(true);
    const obs = this.editId()
      ? this.adminService.updateAcademicYear(this.editId(), data)
      : this.adminService.createAcademicYear(data);
    obs.subscribe({
      next: () => { this.saving.set(false); this.cancelForm(); this.load(); },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.error?.message ?? 'No se pudo guardar el año. Vuelve a intentarlo.');
      },
    });
  }

  editYear(y: AcademicYearItem) {
    this.editId.set(y.id);
    // El campo de fecha solo acepta AAAA-MM-DD; la API manda la fecha con hora.
    this.formData.set({
      name: y.name, startDate: y.startDate.slice(0, 10), endDate: y.endDate.slice(0, 10), status: y.status,
    });
    this.showForm.set(true);
  }

  loadPeriods(yearId: string) {
    this.periodsLoadingId.set(yearId);
    this.adminService.getAcademicYearPeriods(yearId).subscribe({
      next: (data) => {
        this.periodsByYearId.update(m => ({ ...m, [yearId]: data }));
        this.periodsLoadingId.set('');
      },
      error: () => {
        this.periodsByYearId.update(m => ({ ...m, [yearId]: [] }));
        this.periodsLoadingId.set('');
      }
    });
  }

  togglePeriods(yearId: string) {
    if (this.expandedYearId() === yearId) {
      this.expandedYearId.set('');
      return;
    }
    this.expandedYearId.set(yearId);
    if (!(yearId in this.periodsByYearId())) {
      this.loadPeriods(yearId);
    }
  }

  periodsFor(yearId: string): AcademicPeriod[] {
    return this.periodsByYearId()[yearId] ?? [];
  }

  statusKey(status: string): string {
    const s = (status || '').toUpperCase();
    if (s === 'ACTIVE' || s === 'ACTIVO') return 'active';
    if (s === 'UPCOMING' || s === 'PROXIMO' || s === 'PRÓXIMO') return 'upcoming';
    return 'closed';
  }

  statusLabel(status: string): string {
    const key = this.statusKey(status);
    if (key === 'active') return 'Activo';
    if (key === 'upcoming') return 'Próximo';
    return 'Cerrado';
  }

  createNewYear() {
    this.formData.set({ name: '', startDate: '', endDate: '', status: 'UPCOMING' });
    this.showForm.set(true);
    this.editId.set('');
  }

  cancelForm() { this.showForm.set(false); this.editId.set(''); }

  update(field: string, value: string) {
    this.formData.update(d => ({ ...d, [field]: value }));
  }
}
