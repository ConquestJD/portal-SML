import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountSettingsComponent } from '../../../shared/components/account-settings/account-settings.component';

@Component({
  selector: 'app-configuracion-padre',
  standalone: true,
  imports: [RouterLink, AccountSettingsComponent],
  templateUrl: './configuracion-padre.component.html',
  styleUrl: './configuracion-padre.component.css',
})
export class ConfiguracionPadreComponent {}
