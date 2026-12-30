import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

/** Ajustes de cuenta de profesores y apoderados. Solo muestra lo que el portal hace de verdad. */
@Component({
  selector: 'app-account-settings',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './account-settings.component.html',
  styleUrl: './account-settings.component.css',
})
export class AccountSettingsComponent {
  private readonly auth = inject(AuthService);

  readonly name = computed(() => this.auth.user()?.name || '—');
  readonly email = computed(() => this.auth.user()?.email || '—');

  logout() {
    this.auth.logout();
  }
}
