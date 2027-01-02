import { GRADE_ORDER, SCHOOL_GRADES } from '../../../shared/utils/grade-progression';

// ── Texto ─────────────────────────────────────────────────────────────────────

/** Sin tildes ni mayúsculas, para comparar lo que se escribe con lo guardado. */
export const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cada palabra buscada debe aparecer en alguno de los datos, sin importar tildes ni orden. */
export function matchesWords(query: string, ...data: (string | null | undefined)[]): boolean {
  const haystack = plain(data.filter(Boolean).join(' '));
  return plain(query).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

export interface PersonName {
  firstName: string;
  lastName: string;
}

interface Account {
  name?: string;
  firstName?: string;
  lastName?: string;
  user?: { firstName?: string; lastName?: string } | null;
}

/** Nombre y apellido por separado. Si solo hay un nombre completo, va entero como apellido. */
export function personName(person: Account | null | undefined): PersonName {
  const firstName = (person?.user?.firstName ?? person?.firstName ?? '').trim();
  const lastName = (person?.user?.lastName ?? person?.lastName ?? '').trim();
  return firstName || lastName ? { firstName, lastName } : { firstName: '', lastName: (person?.name ?? '').trim() };
}

export const fullName = ({ firstName, lastName }: PersonName) => `${firstName} ${lastName}`.trim();

export function initials({ firstName, lastName }: PersonName): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';
}

/** Orden de lista escolar: por apellido y luego por nombre. */
export function byLastName(a: PersonName, b: PersonName): number {
  return a.lastName.localeCompare(b.lastName, 'es') || a.firstName.localeCompare(b.firstName, 'es');
}

/** "1 mes", "3 meses" */
export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** El mensaje que da el servidor, si trae uno. */
export function serverMessage(err: unknown): string {
  const raw = (err as { error?: { error?: { message?: unknown } } } | null)?.error?.error?.message;
  return Array.isArray(raw) ? raw.join('. ') : typeof raw === 'string' ? raw : '';
}

// ── Grados y dinero ───────────────────────────────────────────────────────────

function gradePosition(grade: string): number {
  const index = GRADE_ORDER.findIndex(known => known === grade);
  return index < 0 ? GRADE_ORDER.length : index;
}

export function compareGrades(a: string, b: string): number {
  return gradePosition(a) - gradePosition(b) || a.localeCompare(b, 'es');
}

/** "Inicial 3 años": suelto, "3 años" parece la edad del alumno. Los demás grados ya traen su nivel. */
export function gradeName(grade: string | null | undefined): string {
  const name = grade?.trim() ?? '';
  return levelOf(name) === 'Inicial' ? `Inicial ${name}` : name;
}

/** El nivel de un grado, o vacío si no es uno de los del colegio. */
export function levelOf(grade: string): string {
  return SCHOOL_GRADES.find(({ grades }) => grades.includes(grade.trim()))?.level ?? '';
}

/**
 * El colegio no tiene secciones, pero el servidor guarda una por grado (la crea él, con nombre "A").
 * Devuelve una por grado, en orden, para elegir el grado sin mostrar la sección.
 */
export function onePerGrade<T extends { grade: string; name: string }>(sections: readonly T[]): T[] {
  const grades = new Map<string, T>();
  for (const section of [...sections].sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
    if (!grades.has(section.grade)) grades.set(section.grade, section);
  }
  return [...grades.values()].sort((a, b) => compareGrades(a.grade, b.grade));
}

/** "3ro y 5to Primaria, 1ro Secundaria" */
export function listGrades(grades: Iterable<string>): string {
  const levels = new Map<string, string[]>();
  for (const grade of [...new Set(grades)].filter(Boolean).sort(compareGrades)) {
    const cut = grade.lastIndexOf(' ');
    const level = cut < 0 ? '' : grade.slice(cut + 1);
    levels.set(level, [...(levels.get(level) ?? []), cut < 0 ? grade : grade.slice(0, cut)]);
  }
  return [...levels].map(([level, names]) => {
    const last = names.pop() ?? '';
    const text = `${names.length ? `${names.join(', ')} y ${last}` : last} ${level}`.trim();
    return level === 'años' ? `Inicial ${text}` : text;
  }).join(', ');
}

export function formatMoney(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}

// ── Fechas ────────────────────────────────────────────────────────────────────

export function limaToday(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
}

/** Una fecha sola ("2015-04-03") o el inicio de una fecha con hora, sin moverla de día. */
export function dayAndMonth(iso: string, weekday = false): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-PE', {
    weekday: weekday ? 'long' : undefined, day: 'numeric', month: 'long', timeZone: 'UTC',
  }).replace('setiembre', 'septiembre'); // Como lo escribe el servidor: «Pensión Septiembre 2026».
}

export function longDate(iso: string | null | undefined): string {
  return iso ? `${dayAndMonth(iso)} de ${iso.slice(0, 4)}` : '';
}

/** Un momento exacto (alta, matrícula), en el día que era en Lima. */
export function momentDate(iso: string | null | undefined): string {
  return iso ? longDate(limaToday(new Date(iso))) : '';
}

/** Años cumplidos en la fecha `today` (ambas "AAAA-MM-DD"). */
export function ageOn(birth: string, today = limaToday()): number {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5, 10) < birth.slice(5, 10) ? years - 1 : years;
}
