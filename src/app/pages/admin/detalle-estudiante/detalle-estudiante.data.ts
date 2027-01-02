import type { StudentPaymentItem } from '../../../services/admin.service';
import { fullName, initials, personName } from '../_shared';

/** Nota mínima para aprobar, sobre 20. Es la misma que usan los reportes del servidor. */
export const PASSING_SCORE = 11;

/** Lo que entrega el servidor en las partes de la ficha; solo los campos que se usan. */
interface RawPerson {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
}

export interface RawEnrollment {
  id: string;
  status: string;
  enrolledAt?: string;
  withdrawnAt?: string | null;
  section?: { name?: string; grade?: string } | null;
  academicYear?: { id?: string; name?: string } | null;
}

export interface RawGrade {
  score?: number;
  teacherAssignmentId?: string;
  period?: { id?: string; name?: string; order?: number; academicYearId?: string } | null;
  teacherAssignment?: { course?: { name?: string } | null } | null;
}

export interface RawAttendance {
  id: string;
  date: string;
  status: string;
  notes?: string | null;
  teacherAssignment?: { course?: { name?: string } | null } | null;
}

export interface RawFamily {
  parentId?: string;
  isPrimary?: boolean;
  parent?: { id?: string; relationship?: string | null; user?: RawPerson | null } | null;
}

export interface RawDocument {
  id: string;
  filename?: string;
  name?: string;
  size?: number;
  createdAt?: string;
}

export interface FamilyMember {
  id: string;
  name: string;
  initials: string;
  relationship: string;
  phone: string;
  email: string;
  isPrimary: boolean;
}

export function toFamily(raw: RawFamily[]): FamilyMember[] {
  return raw.map(link => ({
    id: link.parent?.id ?? link.parentId ?? '',
    name: fullName(personName(link.parent)) || 'Sin nombre',
    initials: initials(personName(link.parent)),
    relationship: link.parent?.relationship?.trim() || 'Apoderado',
    phone: link.parent?.user?.phone ?? '',
    email: link.parent?.user?.email ?? '',
    isPrimary: !!link.isPrimary,
  }));
}

// ── Notas ─────────────────────────────────────────────────────────────────────

export interface GradeYear {
  year: string;
  periods: string[];
  courses: { name: string; scores: (number | null)[]; average: number }[];
  /** Cursos con promedio desaprobatorio. */
  low: number;
}

/** Una tabla por año: cada curso con su nota en cada bimestre. Los años no se promedian entre sí. */
export function gradesByYear(raw: RawGrade[], history: RawEnrollment[]): GradeYear[] {
  const years = new Map<string, RawGrade[]>();
  for (const grade of raw) {
    const id = grade.period?.academicYearId ?? '';
    years.set(id, [...(years.get(id) ?? []), grade]);
  }
  return [...years].map(([id, grades]) => {
    const periods = [...new Map(grades.map(g => [g.period?.id ?? '', g.period])).values()]
      .sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));
    const courses = new Map<string, RawGrade[]>();
    for (const grade of grades) {
      const key = grade.teacherAssignmentId ?? grade.teacherAssignment?.course?.name ?? '';
      courses.set(key, [...(courses.get(key) ?? []), grade]);
    }
    const rows = [...courses.values()].map(list => ({
      name: list[0].teacherAssignment?.course?.name ?? 'Curso',
      scores: periods.map(period => list.find(g => g.period?.id === period?.id)?.score ?? null),
      average: list.reduce((sum, g) => sum + (g.score ?? 0), 0) / list.length,
    })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return {
      year: history.find(e => e.academicYear?.id === id)?.academicYear?.name ?? '',
      periods: periods.map(period => period?.name ?? ''),
      courses: rows,
      low: rows.filter(course => course.average < PASSING_SCORE).length,
    };
  }).sort((a, b) => b.year.localeCompare(a.year));
}

// ── Asistencia ────────────────────────────────────────────────────────────────

const ATTENDANCE: Record<string, string> = {
  PRESENT: 'Presente', LATE: 'Tardanza', ABSENT: 'Falta', JUSTIFIED: 'Falta justificada', EXCUSED: 'Falta justificada',
};

export interface AttendanceRow {
  id: string;
  date: string;
  course: string;
  status: string;
  label: string;
  notes: string;
}

export interface AttendanceYear {
  year: string;
  rows: AttendanceRow[];
  /** Todo lo que no fue llegar a tiempo: lo que se revisa con la familia. */
  incidents: AttendanceRow[];
  attended: number;
  late: number;
  absent: number;
  justified: number;
}

export function attendanceByYear(raw: RawAttendance[]): AttendanceYear[] {
  const years = new Map<string, AttendanceRow[]>();
  for (const { id, date, status, notes, teacherAssignment } of raw) {
    const year = date.slice(0, 4);
    const row = {
      id, date, status, label: ATTENDANCE[status] ?? status, notes: notes?.trim() ?? '',
      course: teacherAssignment?.course?.name ?? '',
    };
    years.set(year, [...(years.get(year) ?? []), row]);
  }
  return [...years].sort((a, b) => b[0].localeCompare(a[0])).map(([year, rows]) => {
    const count = (...states: string[]) => rows.filter(row => states.includes(row.status)).length;
    return {
      year, rows, incidents: rows.filter(row => row.status !== 'PRESENT'),
      attended: count('PRESENT', 'LATE'), late: count('LATE'), absent: count('ABSENT'), justified: count('JUSTIFIED', 'EXCUSED'),
    };
  });
}

// ── Pagos ─────────────────────────────────────────────────────────────────────

export interface PaymentYear {
  /** Vacío si el pago no tiene fecha de vencimiento. */
  year: string;
  payments: StudentPaymentItem[];
  overdue: number;
  overdueCount: number;
  paid: number;
  upcoming: number;
}

export function paymentsByYear(payments: StudentPaymentItem[]): PaymentYear[] {
  const years = new Map<string, StudentPaymentItem[]>();
  for (const payment of payments) {
    const year = payment.dueDate?.slice(0, 4) ?? '';
    years.set(year, [...(years.get(year) ?? []), payment]);
  }
  return [...years].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => {
    const sum = (status: string) => list.filter(p => p.status === status).reduce((total, p) => total + (p.amount ?? 0), 0);
    return {
      year,
      payments: [...list].sort((a, b) => (a.dueDate ?? a.createdAt ?? '').localeCompare(b.dueDate ?? b.createdAt ?? '')),
      overdue: sum('OVERDUE'), overdueCount: list.filter(p => p.status === 'OVERDUE').length,
      paid: sum('PAID'), upcoming: sum('PENDING'),
    };
  });
}
