import { Location } from '@angular/common';
import { WritableSignal, effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Guarda los filtros de una lista en la dirección (`?grado=…&vista=…`): al volver de una ficha,
 * la lista sigue como estaba. No navega, así que no recarga nada ni llena el historial.
 */
export function keepFilters(filters: Record<string, WritableSignal<string>>): void {
  const location = inject(Location);
  const params = inject(ActivatedRoute).snapshot.queryParamMap;
  for (const [name, value] of Object.entries(filters)) {
    const saved = params.get(name);
    if (saved) value.set(saved);
  }
  effect(() => {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(filters)) if (value()) query.set(name, value());
    location.replaceState(location.path().split('?')[0], query.toString(), location.getState());
  });
}
