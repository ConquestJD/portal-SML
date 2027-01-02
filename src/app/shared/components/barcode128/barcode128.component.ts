import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encodeCode128B } from '../../utils/code128';

/**
 * Código de barras Code 128. Dibuja solo las barras: quien lo usa da el tamaño y deja en blanco,
 * a cada lado, al menos diez veces el ancho de la barra más fina (`--modules` dice cuántas entran).
 */
@Component({
  selector: 'app-barcode128',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (bars(); as code) {
      <svg [attr.viewBox]="'0 0 ' + code.modules + ' 1'" [style.--modules]="code.modules" preserveAspectRatio="none"
           shape-rendering="crispEdges" role="img" [attr.aria-label]="'Código de barras ' + value()"><path [attr.d]="code.path" /></svg>
    }
  `,
})
export class Barcode128Component {
  readonly value = input.required<string>();

  protected readonly bars = computed(() => {
    try {
      const modules = encodeCode128B(this.value().trim());
      if (!modules.length) return null;
      let path = '';
      for (let start = 0; start < modules.length; start++) {
        if (!modules[start]) continue;
        let end = start;
        while (modules[end]) end++;
        path += `M${start} 0H${end}V1H${start}z`;
        start = end;
      }
      return { modules: modules.length, path };
    } catch {
      return null;
    }
  });
}
