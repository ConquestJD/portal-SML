import type {
  AcademicYearItem, AssignmentItem, CampusAttendanceRow, CampusGateStatus, CourseItem, ReportCell, ReportResult,
} from '../../../services/admin.service';
import {
  coursesWithoutTeacher, dayAndMonth, debtors, enrolledCount, feesByMonth, findStudents, formatMoney, gateByGrade,
  teachersWithoutCourses, withoutEnrollment, yearPhase,
} from './dashboard-admin.data';

const person = (id: string, fullName: string, grade: string, status: CampusGateStatus = 'ABSENT'): CampusAttendanceRow => ({
  id, status, scannedAt: null,
  student: { id, studentCode: `s2026${id}`, firstName: '', lastName: '', fullName, grade, level: '', photoUrl: null },
});

const report = (...rows: Record<string, ReportCell>[]): ReportResult => ({
  type: 'x', title: '', generatedAt: '', summary: [], columns: [], groups: [{ title: '', rows }],
});

const fee = (name: string, month: string, status: string, amount = 'S/ 250.00') =>
  ({ name, grade: '1ro Primaria', month, status, amount });

describe('Datos del dashboard del administrador', () => {
  it('agrupa el ingreso por grado, del menor al mayor', () => {
    const rows = gateByGrade([
      person('1', 'Ana', '1ro Secundaria', 'PRESENT'),
      person('2', 'Luis', '2do Primaria', 'LATE'),
      person('3', 'Rosa', '2do Primaria'),
    ]);

    expect(rows).toEqual([
      { label: '2do Primaria', done: 0, alert: 1, rest: 1 },
      { label: '1ro Secundaria', done: 1, alert: 0, rest: 0 },
    ]);
  });

  it('ordena los meses, separa cobrado, retraso y pendiente, y deja fuera lo omitido', () => {
    const rows = feesByMonth(report(
      fee('Ana', 'Septiembre 2026', 'Pendiente'),
      fee('Ana', 'Marzo 2026', 'Pagado', 'S/ 250.50'),
      fee('Luis', 'Marzo 2026', 'Retraso'),
      fee('Rosa', 'Abril 2026', 'Omitido'),
    ));

    expect(rows).toEqual([
      { label: 'Marzo', done: 250.5, alert: 250, rest: 0 },
      { label: 'Septiembre', done: 0, alert: 0, rest: 250 },
    ]);
  });

  it('ordena a los deudores por monto y solo enlaza nombres que no se repiten', () => {
    const roster = [person('1', 'Ana Ríos', ''), person('2', 'Luis Soto', ''), person('3', 'Luis Soto', '')];
    const list = debtors(report(
      fee('Ana Ríos', 'Marzo 2026', 'Retraso'),
      fee('Luis Soto', 'Marzo 2026', 'Retraso'),
      fee('Luis Soto', 'Abril 2026', 'Retraso'),
      fee('Ana Ríos', 'Abril 2026', 'Pagado'),
    ), roster);

    expect(list.map(({ id, name, months, amount }) => [id, name, months, amount])).toEqual([
      ['', 'Luis Soto', 2, 500],
      ['1', 'Ana Ríos', 1, 250],
    ]);
  });

  it('busca sin tildes, por apellido o por código', () => {
    const roster = [person('001', 'María José Ñahui', ''), person('002', 'Mario Peña', '')];

    expect(findStudents(roster, 'nahui maria').map(r => r.id)).toEqual(['001']);
    expect(findStudents(roster, 'S2026002').map(r => r.id)).toEqual(['002']);
    expect(findStudents(roster, '   ')).toEqual([]);
  });

  it('cuenta matriculados y nombra solo a los activos sin matrícula', () => {
    const students = report(
      { name: 'Ana', status: 'Activo', enrolled: 'Sí' },
      { name: 'Luis', status: 'Activo', enrolled: 'No' },
      { name: 'Rosa', status: 'Retirado', enrolled: 'No' },
    );

    expect(enrolledCount(students)).toBe(1);
    expect(withoutEnrollment(students)).toEqual(['Luis']);
  });

  it('un curso sin profesor es el que no tiene asignación vigente en el año', () => {
    const courses = ['a', 'b', 'c'].map(id => ({ id, name: id, grade: '1ro Primaria' }) as CourseItem);
    const assigned = (course: string, academicYearId: string, isActive = true) =>
      ({ course: { id: course }, section: {}, academicYearId, isActive }) as AssignmentItem;

    const orphan = coursesWithoutTeacher(courses, [
      assigned('a', '2026'), assigned('b', '2025'), assigned('c', '2026', false),
    ], '2026');
    expect(orphan.map(c => c.id)).toEqual(['b', 'c']);
  });

  it('nombra a los profesores activos sin cursos', () => {
    expect(teachersWithoutCourses(report(
      { name: 'Carla', status: 'Activo', courses: 0 },
      { name: 'Raúl', status: 'Activo', courses: 2 },
      { name: 'Inés', status: 'De licencia', courses: 0 },
    ))).toEqual(['Carla']);
  });

  it('sabe si el año escolar no empezó, está en curso o terminó', () => {
    const year = { startDate: '2026-03-01T00:00:00.000Z', endDate: '2026-12-20T00:00:00.000Z' } as AcademicYearItem;

    expect(yearPhase(null, '2026-05-01')).toBe('none');
    expect(yearPhase(year, '2026-02-28')).toBe('before');
    expect(yearPhase(year, '2026-12-20')).toBe('open');
    expect(yearPhase(year, '2026-12-21')).toBe('after');
  });

  it('escribe fechas y montos como se leen en el Perú', () => {
    expect(dayAndMonth('2026-03-01T00:00:00.000Z')).toBe('1 de marzo');
    expect(formatMoney(22000)).toBe('22,000');
    expect(formatMoney(250.5)).toBe('250.50');
  });
});
