import type {
  AssignmentItem, EnrollmentItem, ParentItem, ReportCell, ReportResult, TeacherItem,
} from '../../../services/admin.service';
import { PersonName, byLastName, compareGrades, fullName, listGrades, personName } from '../_shared/format';
import { amountOf, cellText, monthPosition, reportRows } from '../_shared/report';
import { hoursLabel, joinWords, slotsOverlap, sortSlots, weekMinutes } from '../_shared/schedule';

// ── Alumnos del año, con quien responde por ellos ─────────────────────────────

export interface Contact {
  name: string;
  relationship: string;
  phone: string;
}

export interface Pupil {
  id: string;
  name: PersonName;
  grade: string;
  section: string;
  code: string;
  dni: string;
  enrolled: boolean;
  /** Fecha en que se retiró, si se retiró este año. */
  leftAt: string;
  left: boolean;
  contact: Contact | null;
}

type Child = { studentId?: string; student?: { id?: string } };

export function pupilsOf(enrollments: readonly EnrollmentItem[], parents: readonly ParentItem[]): Pupil[] {
  const contacts = new Map<string, Contact>();
  for (const parent of parents) {
    const linked = (parent as { children?: unknown }).children;
    const contact = {
      name: fullName(personName(parent)),
      relationship: parent.relationship?.trim() || 'Apoderado',
      phone: (parent.phone ?? parent.user?.phone ?? '').trim(),
    };
    for (const child of (Array.isArray(linked) ? linked : []) as Child[]) {
      const id = child.studentId ?? child.student?.id ?? '';
      // Con dos apoderados se muestra al que se puede llamar.
      if (!contacts.has(id) || (!contacts.get(id)!.phone && contact.phone)) contacts.set(id, contact);
    }
  }
  return enrollments.map(({ student, section, status, withdrawnAt }) => ({
    id: student.id,
    name: personName(student),
    grade: section?.grade ?? '',
    section: section?.name ?? '',
    code: student.studentCode ?? '',
    dni: student.dni?.trim() ?? '',
    enrolled: status === 'ACTIVE' || status === 'COMPLETED',
    leftAt: withdrawnAt ?? '',
    left: status === 'WITHDRAWN' || status === 'TRANSFERRED',
    contact: contacts.get(student.id) ?? null,
  })).sort((a, b) => compareGrades(a.grade, b.grade) || a.section.localeCompare(b.section, 'es') || byLastName(a.name, b.name));
}

export interface Person {
  key: string;
  name: PersonName;
  grade: string;
  /** Ficha del alumno. `null` si el nombre no identifica a una sola persona. */
  pupil: Pupil | null;
}

/**
 * Los reportes traen nombres, no fichas: se buscan por nombre y grado. El de notas da el grado del curso, que puede no ser
 * el del alumno: si no coincide, basta con que nadie más en el colegio se llame igual.
 */
function finder(pupils: readonly Pupil[]) {
  const known = new Map<string, Pupil | null>();
  for (const pupil of pupils) {
    const name = cellText(fullName(pupil.name));
    for (const key of [name, `${name}|${pupil.grade}`]) known.set(key, known.has(key) ? null : pupil);
  }
  return (row: Record<string, ReportCell>): Person => {
    const name = cellText(row['name']);
    const grade = cellText(row['grade']);
    const key = `${name}|${grade}`;
    const pupil = known.get(known.has(key) ? key : name) ?? null;
    return { key, name: pupil?.name ?? { firstName: '', lastName: name }, grade, pupil };
  };
}

const byGradeAndName = (a: Person, b: Person) => compareGrades(a.grade, b.grade) || byLastName(a.name, b.name);

/** `filter`: un grado, un nivel ("Primaria") o vacío para todo el colegio. */
export const inGrade = (grade: string, filter: string) => !filter || grade === filter || grade.endsWith(` ${filter}`);

export interface Group<T> {
  grade: string;
  rows: T[];
}

export function byGrade<T extends { grade: string }>(rows: readonly T[]): Group<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const list = groups.get(row.grade);
    if (list) list.push(row);
    else groups.set(row.grade, [row]);
  }
  return [...groups].map(([grade, list]) => ({ grade: grade || 'Sin grado', rows: list }))
    .sort((a, b) => compareGrades(a.grade, b.grade));
}

export function onlyGrade(report: ReportResult, filter: string): ReportResult {
  if (!filter) return report;
  return { ...report, groups: [{ title: '', rows: reportRows(report).filter(row => inGrade(cellText(row['grade']), filter)) }] };
}

// ── Pensiones ─────────────────────────────────────────────────────────────────

export type FeeState = 'paid' | 'late' | 'due' | 'waived';

const FEE_STATES: Record<string, FeeState> = { Pagado: 'paid', Retraso: 'late', Pendiente: 'due', Omitido: 'waived' };
const REMOVED = 'Alumno eliminado';

export interface Account extends Person {
  fees: Map<string, FeeState>;
  late: string[];
  owed: number;
}

export function feeAccounts(report: ReportResult, pupils: readonly Pupil[]) {
  const person = finder(pupils);
  const accounts = new Map<string, Account>();
  const months = new Set<string>();
  /** Cobrado a alumnos que ya no están registrados: cuenta en el total, pero no tiene a quién mostrarse. */
  let removed = 0;
  for (const row of reportRows(report)) {
    const month = cellText(row['month']);
    const state = FEE_STATES[cellText(row['status'])];
    if (row['name'] === REMOVED) {
      if (state === 'paid') removed += amountOf(row['amount']);
      continue;
    }
    if (!state) continue;
    months.add(month);
    const who = person(row);
    const account = accounts.get(who.key) ?? { ...who, fees: new Map<string, FeeState>(), late: [], owed: 0 };
    if (account.fees.get(month) !== 'late') account.fees.set(month, state);
    if (state === 'late') {
      if (!account.late.includes(month)) account.late.push(month);
      account.owed += amountOf(row['amount']);
    }
    accounts.set(who.key, account);
  }
  const inOrder = (a: string, b: string) => monthPosition(a) - monthPosition(b);
  for (const account of accounts.values()) account.late.sort(inOrder);
  return { months: [...months].sort(inOrder), accounts: [...accounts.values()].sort(byGradeAndName), removed };
}

/** "Marzo a mayo y julio": los meses seguidos se resumen. */
export function monthsText(months: readonly string[]): string {
  const runs: string[][] = [];
  for (const month of months) {
    const run = runs[runs.length - 1];
    if (run && monthPosition(month) === monthPosition(run[run.length - 1]) + 1) run.push(month);
    else runs.push([month]);
  }
  const name = (month: string) => month.split(' ')[0].toLowerCase();
  const text = joinWords(runs.flatMap(run => run.length > 2 ? [`${name(run[0])} a ${name(run[run.length - 1])}`] : run.map(name)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ── Asistencia ────────────────────────────────────────────────────────────────

export interface Attendance extends Person {
  present: number;
  late: number;
  justified: number;
  absent: number;
  total: number;
  /** Parte de las clases a las que asistió o faltó con justificación, de 0 a 1. */
  rate: number;
}

export function attendanceRows(report: ReportResult, pupils: readonly Pupil[]): Attendance[] {
  const person = finder(pupils);
  return reportRows(report).map(row => {
    const [present, late, justified, absent] = ['present', 'late', 'justified', 'absent'].map(key => Number(row[key]) || 0);
    const total = present + late + justified + absent;
    return { ...person(row), present, late, justified, absent, total, rate: total ? (total - absent) / total : 0 };
  }).filter(row => row.total).sort(byGradeAndName);
}

export const mostAbsent = (rows: readonly Attendance[]) =>
  rows.filter(row => row.absent).sort((a, b) => b.absent - a.absent || a.rate - b.rate || byLastName(a.name, b.name));

// ── Notas ─────────────────────────────────────────────────────────────────────

/** Nota mínima para aprobar, la misma que usa el servidor. */
export const PASSING = 11;

export interface ScoreRow extends Person {
  scores: (number | null)[];
  failed: { course: string; score: number }[];
  average: number;
}

export interface GradeSheet {
  grade: string;
  courses: { name: string; average: number; failed: number }[];
  rows: ScoreRow[];
  /** Cursos con profesor asignado que todavía no tienen ninguna nota en el periodo. */
  missing: string[];
}

export const periodsWithScores = (report: ReportResult): string[] =>
  [...new Set(reportRows(report).map(row => cellText(row['period'])))];

const average = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function gradeSheets(
  report: ReportResult, period: string, pupils: readonly Pupil[], assignments: readonly AssignmentItem[], yearId: string,
): GradeSheet[] {
  const person = finder(pupils);
  const rows = reportRows(report)
    .filter(row => cellText(row['period']) === period && Number.isFinite(Number(row['score'])))
    .map(row => ({ ...person(row), course: cellText(row['course']), score: Number(row['score']) }));

  return byGrade(rows).map(({ grade, rows: scores }) => {
    const names = [...new Set(scores.map(score => score.course))].sort((a, b) => a.localeCompare(b, 'es'));
    const people = new Map<string, ScoreRow>();
    for (const { course, score, key, name, pupil } of scores) {
      const row: ScoreRow = people.get(key)
        ?? { key, name, grade, pupil, scores: names.map((): number | null => null), failed: [], average: 0 };
      row.scores[names.indexOf(course)] = score;
      if (score < PASSING) row.failed.push({ course, score });
      people.set(key, row);
    }
    for (const row of people.values()) {
      row.average = average(row.scores.filter(score => score !== null));
      row.failed.sort((a, b) => a.score - b.score);
    }
    const pending = new Map<string, Set<string>>();
    for (const { isActive, academicYearId, section, course, teacher } of assignments) {
      if (!isActive || section?.grade !== grade || names.includes(course.name)) continue;
      if (academicYearId !== yearId && section.academicYearId !== yearId) continue;
      pending.set(course.name, (pending.get(course.name) ?? new Set()).add(fullName(personName(teacher))));
    }
    return {
      grade,
      courses: names.map((name, i) => {
        const values = [...people.values()].map(row => row.scores[i]).filter(score => score !== null);
        return { name, average: average(values), failed: values.filter(score => score < PASSING).length };
      }),
      rows: [...people.values()].sort((a, b) => byLastName(a.name, b.name)),
      missing: [...pending].map(([course, teachers]) => `${course} (${[...teachers].filter(Boolean).join(', ')})`)
        .sort((a, b) => a.localeCompare(b, 'es')),
    };
  });
}

// ── Matrícula ─────────────────────────────────────────────────────────────────

export interface SectionCount {
  key: string;
  grade: string;
  section: string;
  enrolled: number;
  left: number;
}

export function sectionCounts(pupils: readonly Pupil[]): SectionCount[] {
  const counts = new Map<string, SectionCount>();
  for (const { grade, section, enrolled, left } of pupils) {
    const key = `${grade} ${section}`;
    const count = counts.get(key) ?? { key, grade: grade || 'Sin grado', section, enrolled: 0, left: 0 };
    if (enrolled) count.enrolled += 1;
    if (left) count.left += 1;
    counts.set(key, count);
  }
  return [...counts.values()].sort((a, b) => compareGrades(a.grade, b.grade) || a.section.localeCompare(b.section, 'es'));
}

/** Lo que el colegio necesita para identificar al alumno o llamar a su casa y no está registrado. */
export function missingData(pupil: Pupil): string[] {
  return [
    pupil.dni ? '' : 'DNI',
    !pupil.contact ? 'apoderado' : pupil.contact.phone ? '' : 'teléfono del apoderado',
  ].filter(Boolean);
}

/** Alumnos activos que no están matriculados en el año. */
export function notEnrolled(report: ReportResult): { name: string; grade: string }[] {
  return reportRows(report)
    .filter(row => row['status'] === 'Activo' && row['enrolled'] === 'No')
    .map(row => ({ name: cellText(row['name']), grade: cellText(row['grade']) }));
}

// ── Profesores ────────────────────────────────────────────────────────────────

export interface TeacherLoad {
  id: string;
  name: PersonName;
  grades: string[];
  /** "Matemática (3ro y 5to Primaria)" */
  courses: string[];
  count: number;
  minutes: number;
  unscheduled: number;
  /** Clases suyas a la misma hora en aulas distintas. */
  clashes: string[];
}

export function teacherLoads(teachers: readonly TeacherItem[], yearId: string): TeacherLoad[] {
  return teachers.map(teacher => {
    // Un curso con dos secciones comparte horario: cuenta una vez.
    const courses = new Map((teacher.assignments ?? [])
      .filter(({ academicYearId, section }) => (academicYearId ?? section?.academicYearId) === yearId)
      .map(({ course, section }) => [course?.id ?? `${course?.name}|${section?.grade}`, {
        name: course?.name ?? 'Curso', grade: section?.grade ?? course?.grade ?? '', schedule: course?.schedule ?? [],
      }] as const));
    const taught = [...courses.values()];
    const names = [...new Set(taught.map(course => course.name))].sort((a, b) => a.localeCompare(b, 'es'));
    const classes = sortSlots(taught.flatMap(course => course.schedule.map(slot => ({ ...slot, course }))));
    const clashes = classes.flatMap((a, i) => classes.slice(i + 1)
      .filter(b => b.course !== a.course && slotsOverlap(a, b))
      .map(b => `${a.day} de ${hoursLabel(a)}: ${a.course.name} en ${a.course.grade} y ${b.course.name} en ${b.course.grade}`));
    return {
      id: teacher.id,
      name: personName(teacher),
      grades: [...new Set(taught.map(course => course.grade))],
      courses: names.map(name => `${name} (${listGrades(taught.filter(course => course.name === name).map(course => course.grade))})`),
      count: taught.length,
      minutes: taught.reduce((total, course) => total + weekMinutes(course.schedule), 0),
      unscheduled: taught.filter(course => !course.schedule.length).length,
      clashes,
    };
  }).sort((a, b) => b.minutes - a.minutes || b.count - a.count || byLastName(a.name, b.name));
}
