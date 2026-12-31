import { Location } from '@angular/common';
import { Router } from '@angular/router';

/** Vuelve a una de estas direcciones si se venía de ella, tal como estaba (con sus filtros); si no, abre la primera. */
export function goBackTo(router: Router, location: Location, ...paths: string[]): void {
  const previous = router.lastSuccessfulNavigation()?.previousNavigation?.finalUrl;
  if (previous && paths.includes(router.serializeUrl(previous).split('?')[0])) location.back();
  else void router.navigate([paths[0]]);
}
