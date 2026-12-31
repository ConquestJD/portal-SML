import type {
  AcademicYearItem, AssignmentItem, CampusAttendanceRow, CourseItem, ReportCell, ReportResult,
} from '../../../services/admin.service';
import { compareGrades, matchesWords } from '../_shared/format';

export { compareGrades, dayAndMonth, formatMoney, limaToday } from '../_shared/format';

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

/** Cada palabra escrita debe estar en el nombre o en el código, sin importar tildes ni orden. */
export function findStudents(roster: CampusAttendanceRow[], query: string, limit = 6): CampusAttendanceRow[] {
  if (!query.trim()) return [];
  return roster.filter(({ student }) => matchesWords(query, student.fullName, student.studentCode)).slice(0, limit);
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
