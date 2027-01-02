/** El horario de un curso en una línea: "Lunes 08:00–09:30 · Miércoles 10:00–11:30". */
export function scheduleLabel(schedule?: { day?: string; startTime?: string; endTime?: string }[] | null): string {
  return (schedule ?? [])
    .map(({ day, startTime, endTime }) => [day, [startTime, endTime].filter(Boolean).join('–')].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' · ');
}
