import type { ReportCell, ReportResult } from '../../../services/admin.service';

/** Una fila de la tabla con barra: lo cumplido, lo que pide atención y lo que aún falta. */
export interface ShareRow {
  label: string;
  done: number;
  alert: number;
  rest: number;
}

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const cellText = (value: ReportCell | undefined): string => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Los reportes entregan el dinero escrito: "S/ 250.00". */
export const amountOf = (value: ReportCell | undefined): number => Number(cellText(value).replace(/[^\d.]/g, '')) || 0;

export const reportRows = (report: ReportResult | null) => report?.groups.flatMap(group => group.rows) ?? [];

/** Lugar de "Marzo 2026" en el calendario. Los que no se reconocen van al final. */
export function monthPosition(label: string): number {
  const [name, year] = label.toLowerCase().split(' ');
  const month = MONTHS.indexOf(name);
  return month < 0 ? Number.MAX_SAFE_INTEGER : Number(year) * 12 + month;
}

export function feesByMonth(report: ReportResult | null): ShareRow[] {
  const rows = new Map<string, ShareRow>();
  for (const fee of reportRows(report)) {
    const label = cellText(fee['month']);
    const row = rows.get(label) ?? { label, done: 0, alert: 0, rest: 0 };
    const amount = amountOf(fee['amount']);
    if (fee['status'] === 'Pagado') row.done += amount;
    else if (fee['status'] === 'Retraso') row.alert += amount;
    else if (fee['status'] === 'Pendiente') row.rest += amount;
    else continue; // Omitido: no se cobra
    rows.set(label, row);
  }
  return [...rows.values()]
    .sort((a, b) => monthPosition(a.label) - monthPosition(b.label))
    .map(row => ({ ...row, label: row.label.replace(/ \d{4}$/, '') }));
}
