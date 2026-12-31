import { computed, signal } from '@angular/core';

/** Fila de una lista cuya tarjeta se ve al lado. Mientras no se elija una que siga a la vista, la primera. */
export function pickRow<T extends { id: string }>(rows: () => readonly T[]) {
  const id = signal('');
  return { id, row: computed(() => rows().find(row => row.id === id()) ?? rows()[0]) };
}
