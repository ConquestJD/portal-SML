import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService, UserItem } from '../../../services/admin.service';
import { AuthService } from '../../../services/auth.service';
import {
  AccessInfo, AdminRecordCardComponent, Notice, PEOPLE_SHARED, PersonName, byLastName, fullName, initials, matchesWords,
  personName, pickRow, plural, takeNotice,
} from '../_shared';

/** Con pocas cuentas se ven todas a la vez y un buscador sobra. */
const SEARCH_FROM = 9;

const BLOCKED: Record<string, string> = { suspendido: 'Cuenta suspendida', inactivo: 'Cuenta inactiva' };

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminRecordCardComponent, ...PEOPLE_SHARED],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.css',
})
export class UsuariosComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly auth = inject(AuthService);

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private readonly users = signal<UserItem[]>([]);
  protected readonly query = signal('');

  protected readonly plural = plural;
  protected readonly fullName = fullName;
  protected readonly initials = initials;

  private readonly rows = computed(() => this.users()
    .map(user => ({
      id: user.id, name: personName(user), email: user.email, phone: user.phone ?? '',
      own: user.id === this.auth.user()?.id, blocked: BLOCKED[user.displayStatus ?? ''] ?? '',
    }))
    .sort((a, b) => byLastName(a.name, b.name)));
  protected readonly total = computed(() => this.rows().length);
  protected readonly searchable = computed(() => this.total() >= SEARCH_FROM);
  protected readonly shown = computed(() =>
    this.rows().filter(row => matchesWords(this.query(), fullName(row.name), row.email, row.phone)));

  protected readonly picked = pickRow(this.shown);

  /** Datos de acceso recién restablecidos, mientras el administrador los copia. */
  protected readonly access = signal<AccessInfo | null>(null);
  protected readonly notice = signal<Notice | null>(takeNotice());

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.loading.set(true);
    this.failed.set(false);
    this.admin.getAllUsers({ role: 'ADMIN' }).subscribe({
      next: ({ data }) => {
        this.users.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected resetPassword(row: { id: string; name: PersonName; email: string }) {
    const name = fullName(row.name);
    if (!confirm(`¿Crear una contraseña temporal para ${name}? La actual dejará de funcionar y se cerrarán sus sesiones.`)) return;
    this.notice.set(null);
    this.admin.resetUserPassword(row.id).subscribe({
      next: ({ tempPassword }) =>
        this.access.set({ title: `Contraseña nueva de ${name}`, username: row.email, password: tempPassword }),
      error: () => this.notice.set({ text: `No se pudo restablecer la contraseña de ${name}. Vuelve a intentarlo.`, error: true }),
    });
  }
}
