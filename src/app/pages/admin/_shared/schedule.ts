import type { ScheduleSlot } from '../../../services/admin.service';
import { PREDEFINED_SUBJECTS, findSubjectByName } from '../../../shared/data/predefined-subjects';
import { resolveCourseSubject } from '../../../shared/utils/course-cover';
import { plain } from './format';

export const SCHOOL_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;

/** Lugar del día en la semana. Los que no se reconocen van al final. */
export function dayPosition(day: string): number {
  const index = SCHOOL_DAYS.findIndex(known => plain(known) === plain(day.trim()));
  return index < 0 ? SCHOOL_DAYS.length : index;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

/** "9 h", "1 h 30 min", "45 min" */
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}

export function weekMinutes(slots: readonly ScheduleSlot[]): number {
  return slots.reduce((total, slot) => total + Math.max(0, toMinutes(slot.endTime) - toMinutes(slot.startTime)), 0);
}

export const hoursLabel = (slot: Pick<ScheduleSlot, 'startTime' | 'endTime'>) => `${slot.startTime} a ${slot.endTime}`;

/** "a, b y c" */
export function joinWords(words: readonly string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} y ${words[words.length - 1]}`;
}

/** Los días que comparten hora van juntos: "Martes y jueves, 09:00 a 11:00". */
export function whenTaught(slots: readonly ScheduleSlot[]): string[] {
  const byHour = new Map<string, string[]>();
  for (const slot of sortSlots(slots)) byHour.set(hoursLabel(slot), [...(byHour.get(hoursLabel(slot)) ?? []), slot.day]);
  return [...byHour].map(([hours, days]) => {
    const text = joinWords(days).toLowerCase();
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}, ${hours}`;
  });
}

export function sortSlots<T extends ScheduleSlot>(slots: readonly T[]): T[] {
  return [...slots].sort((a, b) => dayPosition(a.day) - dayPosition(b.day) || a.startTime.localeCompare(b.startTime));
}

export function slotsOverlap(a: ScheduleSlot, b: ScheduleSlot): boolean {
  return plain(a.day.trim()) === plain(b.day.trim()) && a.startTime < b.endTime && a.endTime > b.startTime;
}

// ── Color de cada materia ─────────────────────────────────────────────────────

const NIGHT = [0, 24, 47];
const MIN_CONTRAST = 5.5;

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));

export function contrastWithWhite(hex: string): number {
  const [r, g, b] = channels(hex).map(value => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** El color de la materia, hundido en el azul del colegio hasta que el texto blanco se lea encima. */
export function subjectColor(name: string, own?: string | null): string {
  const known = findSubjectByName(name) ?? PREDEFINED_SUBJECTS.find(subject => subject.coverKey === resolveCourseSubject(name));
  const base = channels(/^#[0-9a-f]{6}$/i.test(own ?? '') ? own! : known?.color ?? '#003366');
  for (let share = 0.2; ; share += 0.1) {
    const mixed = '#' + base.map((c, i) => Math.round(c * (1 - share) + NIGHT[i] * share).toString(16).padStart(2, '0')).join('');
    if (share > 0.95 || contrastWithWhite(mixed) >= MIN_CONTRAST) return mixed;
  }
}
