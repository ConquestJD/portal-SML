export type CsvCell = string | number;

function escaped(value: CsvCell): string {
  // Un DNI que empieza en 0 es texto: como número, Excel le quitaría el cero.
  if (typeof value === 'string' && /^0\d+$/.test(value)) return `"=""${value}"""`;
  // Excel lee como fórmula lo que empieza con estos signos.
  const text = String(value).replace(/^(?=[=@])/, ' ');
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Texto que Excel abre en columnas y con sus tildes. */
export function csvText(columns: readonly string[], rows: readonly CsvCell[][]): string {
  return `\uFEFF${[columns, ...rows].map(row => row.map(escaped).join(';')).join('\r\n')}`;
}

export function downloadCsv(name: string, columns: readonly string[], rows: readonly CsvCell[][]): void {
  const url = URL.createObjectURL(new Blob([csvText(columns, rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
