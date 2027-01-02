import { AcademicPeriod, AcademicYearItem, CourseItem, ReportResult, isActiveAcademicYear } from '../../../services/admin.service';
import { GRADE_ORDER, gradeLevel } from '../../../shared/utils/grade-progression';
import { PredefinedSubject, SchoolLevel } from '../../../shared/data/predefined-subjects';
import { amountOf, cellText, dayAndMonth, joinWords, plain, reportRows } from '../_shared';

const DAY = 86_400_000;
const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((day(to) - day(from)) / DAY);

// ── Año escolar ───────────────────────────────────────────────────────────────

export interface YearsAround {
  active: AcademicYearItem | null;
  /** El anterior al activo: desde ahí se pasan los alumnos. */
  previous: AcademicYearItem | null;
  /** El que sigue al activo, ya creado. */
  next: AcademicYearItem | null;
}

export function yearsAround(years: readonly AcademicYearItem[]): YearsAround {
  const byStart = [...years].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const active = byStart.find(year => isActiveAcademicYear(year.status)) ?? null;
  if (!active) return { active, previous: null, next: null };
  const at = byStart.indexOf(active);
  return { active, previous: byStart[at - 1] ?? null, next: byStart[at + 1] ?? null };
}

/** El año que sigue, con las mismas fechas un año después. */
export function followingYear(year: AcademicYearItem | null, today: string) {
  const later = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4, 10).replace('-02-29', '-02-28')}`;
  const start = year ? later(year.startDate) : `${today.slice(0, 4)}-03-01`;
  const end = year ? later(year.endDate) : `${today.slice(0, 4)}-12-20`;
  return { name: start.slice(0, 4), startDate: start, endDate: end };
}

export interface CalendarPart {
  id: string;
  name: string;
  dates: string;
  /** Lugar en la barra del año, en porcentaje. */
  from: number;
  width: number;
  state: 'done' | 'now' | 'next';
  /** "Termina en 12 días" */
  note: string;
}

const days = (count: number) => count === 1 ? '1 día' : `${count} días`;

export function calendarOf(year: AcademicYearItem, periods: readonly AcademicPeriod[], today: string) {
  const length = daysBetween(year.startDate, year.endDate) + 1;
  const position = (iso: string) => Math.min(100, Math.max(0, daysBetween(year.startDate, iso) / length * 100));
  let upcoming = false;
  const parts = periods.map(({ id, name, startDate, endDate }): CalendarPart => {
    const [toStart, toEnd] = [daysBetween(today, startDate), daysBetween(today, endDate)];
    const state = toEnd < 0 ? 'done' : toStart > 0 ? 'next' : 'now';
    let note = state !== 'now' ? '' : toEnd ? `Termina en ${days(toEnd)}` : 'Termina hoy';
    // Cuánto falta solo importa para el que viene
    if (state === 'next' && !upcoming) {
      upcoming = true;
      note = `Empieza en ${days(toStart)}`;
    }
    const from = position(startDate);
    return { id, name, dates: `${dayAndMonth(startDate)} al ${dayAndMonth(endDate)}`, from, width: position(endDate) + 100 / length - from, state, note };
  });
  /** El año de unos bimestres que no caen dentro de este: quedaron de otro y hay que corregirlos. */
  const stray = periods.find(period => daysBetween(period.endDate, year.startDate) > 0 || daysBetween(year.endDate, period.startDate) > 0);
  const inside = daysBetween(year.startDate, today) >= 0 && daysBetween(today, year.endDate) >= 0;
  return { parts, stray: stray?.startDate.slice(0, 4) ?? '', today: inside ? position(today) : null, months: monthsOf(year).map(month => ({ name: month.name.slice(0, 3), from: position(month.start) })) };
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Los meses que abarca el año escolar: el servidor crea una cuota por cada uno. */
export function monthsOf(year: AcademicYearItem): { name: string; start: string }[] {
  const months: { name: string; start: string }[] = [];
  const last = year.endDate.slice(0, 7);
  let [y, m] = year.startDate.slice(0, 7).split('-').map(Number);
  for (let key = year.startDate.slice(0, 7); key <= last && months.length < 24; key = `${y}-${String(m).padStart(2, '0')}`) {
    months.push({ name: MONTHS[m - 1], start: `${key}-01` });
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return months;
}

// ── Pensión ───────────────────────────────────────────────────────────────────

export interface Fees {
  /** Cuotas pendientes o en retraso: las que cambian de monto. */
  open: number;
  openTotal: number;
  paid: number;
}

export function feesOf(reports: readonly ReportResult[]): Fees {
  const fees: Fees = { open: 0, openTotal: 0, paid: 0 };
  for (const row of reports.flatMap(reportRows)) {
    const status = cellText(row['status']);
    if (status === 'Pagado') fees.paid++;
    if (status !== 'Pendiente' && status !== 'Retraso') continue;
    fees.open++;
    fees.openTotal += amountOf(row['amount']);
  }
  return fees;
}

/** Un monto escrito a mano: "280", "280.50" o "280,50". `null` si no es un monto. */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(/^s\/\s*/i, '').replace(',', '.');
  const amount = /^\d{1,6}(\.\d{1,2})?$/.test(clean) ? Number(clean) : 0;
  return amount >= 1 ? amount : null;
}

// ── Materias ──────────────────────────────────────────────────────────────────

export const LEVELS: { id: SchoolLevel; label: string }[] = [
  { id: 'inicial', label: 'Inicial' }, { id: 'primaria', label: 'Primaria' }, { id: 'secundaria', label: 'Secundaria' },
];

export interface Coverage {
  /** La materia es de este nivel. */
  taught: boolean;
  text: string;
  note: string;
}

const sameName = (a: string, b: string) => plain(a.trim()) === plain(b.trim());
export const coursesOf = (name: string, courses: readonly CourseItem[]) => courses.filter(course => sameName(course.name, name));

/** En qué grados de un nivel ya hay curso de la materia, y en cuáles falta. */
export function coverageOf(subject: PredefinedSubject, level: SchoolLevel, courses: readonly CourseItem[]): Coverage {
  const grades = GRADE_ORDER.filter(grade => gradeLevel(grade).toLowerCase() === level);
  const found = new Set(coursesOf(subject.name, courses).map(course => course.grade?.trim()));
  const missing = grades.filter(grade => !found.has(grade)).map(grade => grade.split(' ')[0]);
  const count = grades.length - missing.length;
  if (!subject.levels.includes(level)) return { taught: false, text: 'No se dicta', note: count ? `Hay curso en ${count === 1 ? '1 grado' : `${count} grados`}` : '' };
  if (!count) return { taught: true, text: 'Sin cursos todavía', note: '' };
  return { taught: true, text: missing.length ? `${count} de ${grades.length} grados` : `Los ${grades.length} grados`, note: missing.length ? `Falta en ${joinWords(missing)}${level === 'inicial' ? ' años' : ''}` : '' };
}

/** Materias de cursos ya creados que no están en la lista: sin ellas no se puede crear otro igual. */
export function unlistedSubjects(subjects: readonly PredefinedSubject[], courses: readonly CourseItem[]): string[] {
  const names = new Map<string, string>();
  for (const { name } of courses) {
    if (name?.trim() && !subjects.some(subject => sameName(subject.name, name))) names.set(plain(name.trim()), name.trim());
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'es'));
}
