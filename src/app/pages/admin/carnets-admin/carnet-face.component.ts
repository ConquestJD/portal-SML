import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input } from '@angular/core';
import { Barcode128Component } from '../../../shared/components/barcode128/barcode128.component';
import { GradeNamePipe } from '../_shared/pipes/admin-pipes';
import { CARNET_CSS } from './carnet-face.styles';

export interface Carnet {
  firstName: string;
  lastName: string;
  grade: string;
  code: string;
  year: string;
  photo: string | null;
}

/**
 * El carnet del alumno, 85,6 × 54 mm: el tamaño de una tarjeta bancaria.
 * Es el único dibujo del carnet: lo usan la pantalla y la impresión (print-carnet.ts).
 * Todas las medidas salen de `--mm`; quien lo muestra más grande o más chico solo cambia ese valor.
 */
@Component({
  selector: 'app-carnet-face',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Sin aislar: los mismos estilos viajan tal cual al documento que se imprime.
  encapsulation: ViewEncapsulation.None,
  imports: [Barcode128Component, GradeNamePipe],
  template: `
    @let data = carnet();
    <article class="carnet">
      <!-- Foto: laguna Uspaccocha, Santuario Nacional de Ampay (Abancay). Peter Stewart, dominio público -->
      <div class="carnet__band"><img src="/images/login/laguna-uspaccocha-1200.webp" alt="" /></div>
      <img class="carnet__crest" src="/images/login/escudo-sml-400.webp" alt="" />
      <p class="carnet__school"><span>Colegio</span> Santa María Laura</p>
      <div class="carnet__photo">
        <!-- Queda debajo de la foto: si no hay, o no carga, se ve la silueta -->
        <svg viewBox="0 0 24 30" aria-hidden="true"><path d="M6.8 11.3a5.2 5.2 0 1 0 10.4 0a5.2 5.2 0 1 0 -10.4 0M1.6 30.500c.3-7.100 4-10.900 10.400-10.900s10.100 3.800 10.400 10.900z" /></svg>
        @if (data.photo) { <img [src]="data.photo" alt="" [attr.loading]="lazy() ? 'lazy' : null" /> }
      </div>
      <p class="carnet__year"><span>Estudiante</span> {{ data.year }}</p>
      <div class="carnet__who" [class.carnet__who--long]="long()">
        <p class="carnet__name"><b>{{ data.lastName }}</b> {{ data.firstName }}</p>
        <p class="carnet__grade">{{ data.grade | gradeName }}</p>
      </div>
      <div class="carnet__code">
        <app-barcode128 [value]="data.code" />
        <p>{{ data.code }}</p>
      </div>
    </article>
  `,
  styles: [CARNET_CSS],
})
export class CarnetFaceComponent {
  readonly carnet = input.required<Carnet>();
  /** En una lista larga las fotos se piden al acercarse; al imprimir, todas de una vez. */
  readonly lazy = input(true);

  /** Un nombre largo baja de tamaño para no llegar al código de barras. */
  protected readonly long = computed(() => {
    const { firstName, lastName } = this.carnet();
    return lastName.length > 19 || firstName.length > 23;
  });
}
