import type { AcademicYearItem, CampusAttendanceDay, CampusGateStatus } from '../../../services/admin.service';
import type { Contact } from '../_shared/contacts';
import { PersonName, byLastName, compareGrades, personName } from '../_shared/format';

export interface Entry {
  id: string;
  name: PersonName;
  grade: string;
  code: string;
  photo: string | null;
  status: CampusGateStatus;
  /** Hora de Lima, "07:58". Vacía si no ingresó. */
  time: string;
  contact: Contact | null;
}

export function entriesOf(day: CampusAttendanceDay | null, contacts: ReadonlyMap<string, Contact>): Entry[] {
  const rows = day?.roster?.length ? day.roster : day?.records ?? [];
  return rows.map(({ student, status, scannedAt }) => ({
    id: student.id,
    name: student.firstName || student.lastName ? personName(student) : personName({ name: student.fullName }),
    grade: student.grade?.trim() || 'Sin grado',
    code: student.studentCode,
    photo: student.photoUrl || null,
    status,
    time: limaTime(scannedAt),
    contact: contacts.get(student.id) ?? null,
  })).sort((a, b) => compareGrades(a.grade, b.grade) || byLastName(a.name, b.name));
}

export function limaTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-PE', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Lima',
  });
}

export interface Tally {
  total: number;
  onTime: number;
  late: number;
  absent: number;
}

export function tally(entries: readonly Entry[]): Tally {
  const late = entries.filter(entry => entry.status === 'LATE').length;
  const absent = entries.filter(entry => entry.status === 'ABSENT').length;
  return { total: entries.length, onTime: entries.length - late - absent, late, absent };
}

export interface GradeEntries extends Tally {
  grade: string;
  entries: Entry[];
}

/** Las entradas ya vienen ordenadas por grado. */
export function byGrade(entries: readonly Entry[]): GradeEntries[] {
  const grades = new Map<string, Entry[]>();
  for (const entry of entries) grades.set(entry.grade, [...(grades.get(entry.grade) ?? []), entry]);
  return [...grades].map(([grade, list]) => ({ grade, entries: list, ...tally(list) }));
}

export type DayKind = 'open' | 'nobody' | 'outside' | 'weekend' | 'waiting' | 'unused';

/** Sin un solo ingreso, una lista de «faltas» engañaría: antes hay que decir por qué no hay ninguno. */
export function dayKind(date: string, today: string, entries: readonly Entry[], year: AcademicYearItem | null): DayKind {
  if (entries.some(entry => entry.status !== 'ABSENT')) return 'open';
  if (!entries.length) return 'nobody';
  if (year && (date < year.startDate.slice(0, 10) || date > year.endDate.slice(0, 10))) return 'outside';
  if ([0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay())) return 'weekend';
  return date === today ? 'waiting' : 'unused';
}

export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T12:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}
