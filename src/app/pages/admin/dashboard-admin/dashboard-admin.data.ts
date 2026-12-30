import type {
  AcademicYearItem, AssignmentItem, CampusAttendanceRow, CourseItem, ReportCell, ReportResult,
} from '../../../services/admin.service';
import { GRADE_ORDER } from '../../../shared/utils/grade-progression';

/** Una fila de la tabla con barra: lo cumplido, lo que pide atención y lo que aún falta. */
export interface ShareRow {
  label: string;
  done: number;
  alert: number;
  rest: number;
}

export interface Debtor {
  /** Ficha del alumno. Vacío si el nombre no identifica a una sola persona. */
  id: string;
  name: string;
  grade: string;
  months: number;
  amount: number;
}

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const text = (value: ReportCell | undefined): string => String(value ?? '').trim();

/** Los reportes entregan el dinero escrito: "S/ 250.00". */
const amountOf = (value: ReportCell | undefined): number => Number(text(value).replace(/[^\d.]/g, '')) || 0;

const reportRows = (report: ReportResult | null) => report?.groups.flatMap(group => group.rows) ?? [];

function gradePosition(grade: string): number {
  const index = GRADE_ORDER.findIndex(known => known === grade);
  return index < 0 ? GRADE_ORDER.length : index;
}

export function compareGrades(a: string, b: string): number {
  return gradePosition(a) - gradePosition(b) || a.localeCompare(b, 'es');
}

export function formatMoney(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}

// ── Fechas: siempre "AAAA-MM-DD", sin zona horaria ────────────────────────────

export function limaToday(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
}

export function dayAndMonth(iso: string, weekday = false): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-PE', {
    weekday: weekday ? 'long' : undefined, day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}

export type YearPhase = 'none' | 'before' | 'open' | 'after';

export function yearPhase(year: AcademicYearItem | null, today: string): YearPhase {
  if (!year) return 'none';
  if (today < year.startDate.slice(0, 10)) return 'before';
  return today > year.endDate.slice(0, 10) ? 'after' : 'open';
}

// ── Ingreso de hoy ────────────────────────────────────────────────────────────

export function gateByGrade(roster: CampusAttendanceRow[]): ShareRow[] {
  const rows = new Map<string, ShareRow>();
  for (const { status, student } of roster) {
    const label = student.grade.trim() || 'Sin grado';
    const row = rows.get(label) ?? { label, done: 0, alert: 0, rest: 0 };
    if (status === 'PRESENT') row.done += 1;
    else if (status === 'LATE') row.alert += 1;
    else row.rest += 1;
    rows.set(label, row);
  }
  return [...rows.values()].sort((a, b) => compareGrades(a.label, b.label));
}

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cada palabra escrita debe estar en el nombre o en el código, sin importar tildes ni orden. */
export function findStudents(roster: CampusAttendanceRow[], query: string, limit = 6): CampusAttendanceRow[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return roster
    .filter(({ student }) => {
      const haystack = plain(`${student.fullName} ${student.studentCode}`);
      return words.every(word => haystack.includes(word));
    })
    .slice(0, limit);
}

// ── Pensiones ─────────────────────────────────────────────────────────────────

function monthPosition(label: string): number {
  const [name, year] = label.toLowerCase().split(' ');
  const month = MONTHS.indexOf(name);
  return month < 0 ? Number.MAX_SAFE_INTEGER : Number(year) * 12 + month;
}

export function feesByMonth(report: ReportResult | null): ShareRow[] {
  const rows = new Map<string, ShareRow>();
  for (const fee of reportRows(report)) {
    const label = text(fee['month']);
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

/** El reporte trae nombres, no fichas: la ficha sale de la nómina del día. */
export function debtors(report: ReportResult | null, roster: CampusAttendanceRow[]): Debtor[] {
  const ids = new Map<string, string>();
  for (const { student } of roster) ids.set(student.fullName, ids.has(student.fullName) ? '' : student.id);

  const people = new Map<string, Debtor>();
  for (const fee of reportRows(report)) {
    if (fee['status'] !== 'Retraso') continue;
    const name = text(fee['name']);
    const grade = text(fee['grade']);
    const key = `${name}|${grade}`;
    const person = people.get(key) ?? { id: ids.get(name) ?? '', name, grade, months: 0, amount: 0 };
    person.months += 1;
    person.amount += amountOf(fee['amount']);
    people.set(key, person);
  }
  return [...people.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'));
}

// ── Matrícula y cursos ────────────────────────────────────────────────────────

export function enrolledCount(report: ReportResult | null): number {
  return reportRows(report).filter(row => row['enrolled'] === 'Sí').length;
}

export function withoutEnrollment(report: ReportResult | null): string[] {
  return reportRows(report)
    .filter(row => row['status'] === 'Activo' && row['enrolled'] === 'No')
    .map(row => text(row['name']));
}

export function coursesWithoutTeacher(
  courses: CourseItem[], assignments: AssignmentItem[], yearId: string,
): CourseItem[] {
  const taught = new Set(
    assignments
      .filter(a => a.isActive && (a.academicYearId === yearId || a.section?.academicYearId === yearId))
      .map(a => a.course.id),
  );
  return courses
    .filter(course => !taught.has(course.id))
    .sort((a, b) => compareGrades(a.grade ?? '', b.grade ?? '') || a.name.localeCompare(b.name, 'es'));
}

export function teachersWithoutCourses(report: ReportResult | null): string[] {
  return reportRows(report)
    .filter(row => row['status'] === 'Activo' && Number(row['courses']) === 0)
    .map(row => text(row['name']));
}
