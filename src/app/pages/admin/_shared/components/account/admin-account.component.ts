import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AdminService } from '../../../../../services/admin.service';
import { momentDate } from '../../format';
import { AdminEmailComponent } from '../email/admin-email.component';
import { AdminIconComponent } from '../icon/admin-icon.component';
import { AccessInfo, AdminAccessDialogComponent } from '../access-dialog/admin-access-dialog.component';

const STATES: Record<string, string> = {
  activo: 'Activa', suspendido: 'Suspendida', inactivo: 'Inactiva', retirado: 'Inactiva', 'de licencia': 'De licencia',
  active: 'Activa', suspended: 'Suspendida', inactive: 'Inactiva', on_leave: 'De licencia',
};

/** Área «Acceso al portal» de una ficha: con qué usuario entra, si puede entrar y cómo darle otra contraseña. */
@Component({
  selector: 'admin-account',
  standalone: true,
  imports: [AdminAccessDialogComponent, AdminEmailComponent, AdminIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../people-parts.css',
  styles: [`
    :host { display: block; }
    .sml-button { width: 100%; margin-top: 1.375rem; }
    .sheet__body > .alert { margin-top: 0.75rem; }
  `],
  template: `
    <section class="sheet">
      <div class="sheet__head"><h2>Acceso al portal</h2></div>
      <div class="sheet__body">
        <dl class="details">
          <div><admin-icon name="person" /><dt>Usuario</dt><dd><admin-email [value]="username()" /></dd></div>
          <div>
            <admin-icon [name]="state() === 'Activa' ? 'check' : 'alert'" [class.alert]="state() !== 'Activa'" /><dt>Cuenta</dt>
            <dd [class.alert]="state() !== 'Activa'">{{ state() }}{{ state() === 'Suspendida' && reason() ? ': ' + reason() : '' }}</dd>
          </div>
          @if (created()) { <div><admin-icon name="clock" /><dt>Registrada</dt><dd>{{ created() }}</dd></div> }
        </dl>
        <button type="button" class="sml-button sml-button--quiet" [disabled]="busy()" (click)="reset()"><admin-icon name="key" />Restablecer contraseña</button>
        @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
      </div>
    </section>
    <admin-access-dialog [access]="access()" (closed)="access.set(null)" />
  `,
})
export class AdminAccountComponent {
  private readonly admin = inject(AdminService);

  readonly name = input.required<string>();
  readonly username = input.required<string>();
  readonly userId = input.required<string | undefined>();
  readonly status = input<string | undefined>('');
  readonly reason = input<string | null | undefined>('');
  readonly createdAt = input<string | undefined>('');

  protected readonly state = computed(() => STATES[(this.status() ?? '').toLowerCase()] ?? this.status() ?? '');
  protected readonly created = computed(() => momentDate(this.createdAt()));
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** Datos de acceso recién restablecidos, mientras el administrador los copia. */
  protected readonly access = signal<AccessInfo | null>(null);

  protected reset() {
    const id = this.userId();
    if (!id) return;
    if (!confirm(`¿Crear una contraseña temporal para ${this.name()}? La actual dejará de funcionar y se cerrarán sus sesiones.`)) return;
    this.error.set('');
    this.busy.set(true);
    this.admin.resetUserPassword(id).subscribe({
      next: ({ tempPassword }) => {
        this.busy.set(false);
        this.access.set({ title: `Contraseña nueva de ${this.name()}`, username: this.username(), password: tempPassword });
      },
      error: () => {
        this.busy.set(false);
        this.error.set('No se pudo restablecer la contraseña. Vuelve a intentarlo.');
      },
    });
  }
}
