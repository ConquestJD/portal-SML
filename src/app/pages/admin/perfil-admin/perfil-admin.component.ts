import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ProfilePhotoPickerComponent } from '../../../shared/components/profile-photo-picker/profile-photo-picker.component';
import { Notice, PEOPLE_SHARED, fullName, initials, personName, serverMessage } from '../_shared';

const MIN_LENGTH = 8;

type Field = 'current' | 'next' | 'again';

@Component({
  selector: 'app-perfil-admin',
  standalone: true,
  imports: [FormsModule, RouterLink, ProfilePhotoPickerComponent, ...PEOPLE_SHARED],
  templateUrl: './perfil-admin.component.html',
  styleUrl: './perfil-admin.component.css',
})
export class PerfilAdminComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly minLength = MIN_LENGTH;
  protected readonly user = this.auth.user;
  protected readonly name = computed(() => personName(this.user()));
  protected readonly heading = computed(() => fullName(this.name()) || 'Mi perfil');
  protected readonly initials = computed(() => initials(this.name()));
  protected readonly failed = signal(false);
  protected readonly notice = signal<Notice | null>(null);

  // ── Contraseña ──────────────────────────────────────────────────────────────
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly again = signal('');
  protected readonly visible = signal(false);
  protected readonly saving = signal(false);
  protected readonly errors = signal<Partial<Record<Field, string>>>({});

  /** Las mismas reglas que pone el servidor. */
  protected readonly accepted = computed(() => this.next().length >= MIN_LENGTH && /\D/.test(this.next()));
  protected readonly matches = computed(() => !!this.again() && this.again() === this.next());

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.failed.set(false);
    this.auth.getMe().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => this.failed.set(!this.user()) });
  }

  /** Al corregir un campo se quita su aviso. */
  protected edit(field: Field, value: string) {
    this[field].set(value);
    this.errors.update(errors => ({ ...errors, [field]: '' }));
  }

  protected changePassword() {
    if (this.saving()) return;
    const errors: Partial<Record<Field, string>> = {};
    if (!this.current()) errors.current = 'Escribe tu contraseña actual';
    if (this.next().length < MIN_LENGTH) errors.next = `Usa ${MIN_LENGTH} caracteres o más`;
    else if (!this.accepted()) errors.next = 'Añade alguna letra';
    else if (this.next() === this.current()) errors.next = 'Debe ser distinta de la actual';
    if (!this.again()) errors.again = 'Repite la contraseña nueva';
    else if (!this.matches()) errors.again = 'No coincide con la nueva';
    this.errors.set(errors);
    const wrong = Object.keys(errors)[0];
    if (wrong) {
      document.getElementById(`password-${wrong}`)?.focus();
      return;
    }

    this.saving.set(true);
    this.notice.set(null);
    this.auth.changePassword(this.current(), this.next()).subscribe({
      next: () => {
        this.saving.set(false);
        for (const field of [this.current, this.next, this.again]) field.set('');
        this.visible.set(false);
        this.notice.set({ text: 'Contraseña cambiada.' });
      },
      error: err => {
        this.saving.set(false);
        const text = serverMessage(err) || 'No se pudo cambiar la contraseña. Inténtalo de nuevo.';
        if (/current password is incorrect/i.test(text)) {
          this.errors.set({ current: 'No es tu contraseña actual' });
          document.getElementById('password-current')?.focus();
        } else {
          this.notice.set({ text, error: true });
        }
      },
    });
  }
}
