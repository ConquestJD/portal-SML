import { Component } from '@angular/core';
import { AccountSettingsComponent } from '../../../shared/components/account-settings/account-settings.component';

@Component({
  selector: 'app-configuracion-padre',
  standalone: true,
  imports: [AccountSettingsComponent],
  templateUrl: './configuracion-padre.component.html',
  styleUrl: './configuracion-padre.component.css',
})
export class ConfiguracionPadreComponent {}
