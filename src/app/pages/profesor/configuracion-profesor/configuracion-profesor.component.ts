import { Component } from '@angular/core';
import { AccountSettingsComponent } from '../../../shared/components/account-settings/account-settings.component';

@Component({
  selector: 'app-configuracion-profesor',
  standalone: true,
  imports: [AccountSettingsComponent],
  templateUrl: './configuracion-profesor.component.html',
  styleUrl: './configuracion-profesor.component.css',
})
export class ConfiguracionProfesorComponent {}
