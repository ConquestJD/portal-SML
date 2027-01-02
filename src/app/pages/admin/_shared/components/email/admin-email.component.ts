import { Component, computed, input } from '@angular/core';

/** Un correo que, si no cabe en un renglón, se corta antes de la @ y no por cualquier letra. */
@Component({
  selector: 'admin-email',
  standalone: true,
  template: `{{ user() }}<wbr />{{ domain() }}`,
  styles: `:host { overflow-wrap: break-word; }`,
})
export class AdminEmailComponent {
  readonly value = input.required<string>();
  private readonly at = computed(() => (this.value().includes('@') ? this.value().indexOf('@') : this.value().length));
  protected readonly user = computed(() => this.value().slice(0, this.at()));
  protected readonly domain = computed(() => this.value().slice(this.at()));
}
