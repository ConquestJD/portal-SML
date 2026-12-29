import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

const MIN_LENGTH = 8;

@Component({
  selector: 'app-cambiar-contrasena',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './cambiar-contrasena.component.html',
  // Misma identidad visual que el login: ambas pantallas van fuera del menú lateral.
  styleUrls: ['../login/login.component.css', './cambiar-contrasena.component.css'],
})
export class CambiarContrasenaComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly minLength = MIN_LENGTH;
  readonly currentYear = new Date().getFullYear();

  /** Se fija al entrar: al guardar, el usuario deja de tener el cambio pendiente. */
  readonly forced = this.auth.user()?.mustChangePassword === true;

  readonly currentPassword = signal('');
  readonly newPassword = signal('');
  readonly confirmPassword = signal('');
  readonly showPasswords = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly inputType = computed(() => (this.showPasswords() ? 'text' : 'password'));

  submit() {
    if (this.saving()) return;
    const problem = this.validate();
    this.error.set(problem);
    if (problem) return;

    this.saving.set(true);
    this.auth.changePassword(this.currentPassword(), this.newPassword()).subscribe({
      next: () => void this.router.navigateByUrl(this.auth.homeUrl()),
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.describeError(err));
      },
    });
  }

  goBack() {
    void this.router.navigateByUrl(this.auth.homeUrl());
  }

  logout() {
    this.auth.logout();
  }

  private validate(): string {
    const current = this.currentPassword();
    const next = this.newPassword();
    if (!current || !next || !this.confirmPassword()) return 'Completa los tres campos.';
    if (next.length < MIN_LENGTH) return `La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres.`;
    if (/^\d+$/.test(next)) return 'La nueva contraseña no puede ser solo números. Añade alguna letra.';
    if (next === current) return 'La nueva contraseña debe ser distinta de la actual.';
    if (next !== this.confirmPassword()) return 'Las contraseñas no coinciden.';
    return '';
  }

  private describeError(err: { status?: number; error?: { error?: { message?: string | string[] } } }): string {
    if (err?.status === 0) return 'No hay conexión con el servidor. Inténtalo de nuevo.';
    const raw = err?.error?.error?.message;
    const message = Array.isArray(raw) ? raw.join(', ') : raw;
    if (message === 'Current password is incorrect') return 'La contraseña actual no es correcta.';
    return message || 'No se pudo cambiar la contraseña.';
  }
}
