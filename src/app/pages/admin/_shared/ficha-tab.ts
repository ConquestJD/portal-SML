import { Location } from '@angular/common';

/** Deja en la dirección la parte abierta de una ficha (`?tab=pagos`), para poder recargar o volver a ella. */
export function rememberTab(location: Location, tab: string, first: string): void {
  location.replaceState(location.path().split('?')[0], tab === first ? '' : `tab=${tab}`, location.getState());
}
