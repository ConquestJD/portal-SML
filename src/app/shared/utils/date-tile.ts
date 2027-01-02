/** Día y mes por separado, para los cuadritos de fecha de las listas: "5" y "ene". */
function parse(raw?: string | null): Date | null {
  if (!raw) return null;
  // Una fecha sin hora es del colegio, no de Londres: se lee como local
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function tileDay(raw?: string | null): string {
  const date = parse(raw);
  return date ? String(date.getDate()) : '—';
}

export function tileMonth(raw?: string | null): string {
  return parse(raw)?.toLocaleDateString('es-PE', { month: 'short' }).replace('.', '') ?? '';
}
