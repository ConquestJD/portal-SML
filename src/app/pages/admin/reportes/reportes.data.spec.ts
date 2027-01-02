import type { AssignmentItem, EnrollmentItem, ParentItem, ReportCell, ReportResult, TeacherItem } from '../../../services/admin.service';
import { fullName } from '../_shared/format';
import {
  attendanceRows, byGrade, feeAccounts, gradeSheets, inGrade, missingData, monthsText, mostAbsent, notEnrolled, onlyGrade,
  pupilsOf, gradeCounts, teacherLoads,
} from './reportes.data';

const report = (...rows: Record<string, ReportCell>[]) => ({ summary: [], columns: [], groups: [{ title: '', rows }] }) as unknown as ReportResult;
const enrollment = (id: string, firstName: string, lastName: string, grade: string, more: object = {}) => ({
  id: `e-${id}`, status: 'ACTIVE', section: { name: 'A', grade },
  student: { id, firstName, lastName, studentCode: `s-${id}`, dni: '70000001', user: { firstName, lastName } }, ...more,
}) as unknown as EnrollmentItem;
const parent = (firstName: string, phone: string | null, ...children: string[]) => ({
  id: firstName, relationship: 'Madre', user: { firstName, lastName: 'Ríos', phone },
  children: children.map(studentId => ({ studentId, student: { id: studentId } })),
}) as unknown as ParentItem;

const ANA = enrollment('ana', 'Ana', 'Ríos', '1ro Primaria');
const LUIS = enrollment('luis', 'Luis', 'Peña', '2do Secundaria');
const PUPILS = pupilsOf([LUIS, ANA], [parent('Rosa', null, 'ana'), parent('Carmen', '999111222', 'ana')]);

describe('Alumnos de los reportes', () => {
  it('ordena por grado y, con dos apoderados, muestra al que tiene teléfono', () => {
    expect(PUPILS.map(pupil => pupil.id)).toEqual(['ana', 'luis']);
    expect(PUPILS[0].contact).toEqual({ name: 'Carmen Ríos', relationship: 'Madre', phone: '999111222' });
    expect(PUPILS[1].contact).toBeNull();
  });

  it('dice qué dato falta para ubicar al alumno', () => {
    const [noPhone] = pupilsOf([enrollment('x', 'Eva', 'Soto', '1ro Primaria', { student: { id: 'x', firstName: 'Eva', lastName: 'Soto', dni: null } })], [parent('Rosa', null, 'x')]);
    expect(missingData(PUPILS[0])).toEqual([]);
    expect(missingData(PUPILS[1])).toEqual(['apoderado']);
    expect(missingData(noPhone)).toEqual(['DNI', 'teléfono del apoderado']);
  });

  it('filtra por nivel, también Inicial', () => {
    expect(['3 años', '1ro Primaria', '3ro'].filter(grade => inGrade(grade, 'Inicial'))).toEqual(['3 años']);
    expect(['3 años', '1ro Primaria'].filter(grade => inGrade(grade, 'Primaria'))).toEqual(['1ro Primaria']);
  });

  it('cuenta matriculados y retirados por grado', () => {
    const left = enrollment('eva', 'Eva', 'Soto', '1ro Primaria', { status: 'WITHDRAWN', withdrawnAt: '2026-06-12T00:00:00.000Z' });
    expect(gradeCounts(pupilsOf([ANA, left, LUIS], []))).toEqual([
      expect.objectContaining({ grade: '1ro Primaria', enrolled: 1, left: 1 }),
      expect.objectContaining({ grade: '2do Secundaria', enrolled: 1, left: 0 }),
    ]);
  });

  it('avisa solo de los alumnos activos sin matrícula', () => {
    expect(notEnrolled(report(
      { name: 'Eva Soto', grade: '1ro Primaria', status: 'Activo', enrolled: 'No' },
      { name: 'Ana Ríos', grade: '1ro Primaria', status: 'Activo', enrolled: 'Sí' },
      { name: 'Iris Paz', grade: '1ro Primaria', status: 'Suspendido', enrolled: 'No' },
    ))).toEqual([{ name: 'Eva Soto', grade: '1ro Primaria' }]);
  });

  it('filtra por un grado o por un nivel completo', () => {
    expect(inGrade('1ro Primaria', '')).toBe(true);
    expect(inGrade('1ro Primaria', 'Primaria')).toBe(true);
    expect(inGrade('1ro Primaria', '1ro Secundaria')).toBe(false);
    const rows = report({ name: 'Ana', grade: '1ro Primaria' }, { name: 'Luis', grade: '2do Secundaria' });
    expect(onlyGrade(rows, 'Secundaria').groups[0].rows).toEqual([{ name: 'Luis', grade: '2do Secundaria' }]);
    expect(byGrade([{ grade: '' }, { grade: '1ro Primaria' }]).map(group => group.grade)).toContain('Sin grado');
  });
});

describe('Pensiones', () => {
  const fee = (name: string, month: string, status: string, amount = 'S/ 250.00', grade = '1ro Primaria') => ({ name, grade, month: `${month} 2026`, status, amount });

  it('junta los meses de cada alumno y suma solo lo vencido', () => {
    const { months, accounts, removed } = feeAccounts(report(
      fee('Ana Ríos', 'Mayo', 'Retraso', 'S/ 1,250.50'), fee('Ana Ríos', 'Abril', 'Retraso'), fee('Ana Ríos', 'Marzo', 'Pagado'),
      fee('Ana Ríos', 'Junio', 'Pendiente'), fee('Ana Ríos', 'Julio', 'Omitido'), fee('Alumno eliminado', 'Marzo', 'Pagado', 'S/ 250.00', ''),
    ), PUPILS);
    expect(months).toEqual(['Marzo 2026', 'Abril 2026', 'Mayo 2026', 'Junio 2026', 'Julio 2026']);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ owed: 1500.5, late: ['Abril 2026', 'Mayo 2026'], pupil: { id: 'ana' } });
    expect([...accounts[0].fees.values()].sort()).toEqual(['due', 'late', 'late', 'paid', 'waived']);
    expect(removed).toBe(250);
  });

  it('no enlaza a nadie si dos alumnos del grado se llaman igual', () => {
    const twins = pupilsOf([ANA, enrollment('ana2', 'Ana', 'Ríos', '1ro Primaria')], []);
    expect(feeAccounts(report(fee('Ana Ríos', 'Marzo', 'Retraso')), twins).accounts[0].pupil).toBeNull();
  });

  it('resume los meses seguidos', () => {
    expect(monthsText(['Marzo 2026', 'Abril 2026', 'Mayo 2026', 'Julio 2026'])).toBe('Marzo a mayo y julio');
    expect(monthsText(['Marzo 2026', 'Abril 2026'])).toBe('Marzo y abril');
    expect(monthsText(['Diciembre 2026'])).toBe('Diciembre');
  });
});

describe('Asistencia', () => {
  it('no baja la asistencia por tardanzas ni faltas justificadas', () => {
    const rows = attendanceRows(report(
      { name: 'Ana Ríos', grade: '1ro Primaria', present: 6, late: 1, justified: 1, absent: 2 },
      { name: 'Luis Peña', grade: '2do Secundaria', present: 5, late: 5, justified: 0, absent: 0 },
      { name: 'Eva Soto', grade: '2do Secundaria', present: 0, late: 0, justified: 0, absent: 0 },
    ), PUPILS);
    expect(rows.map(row => row.rate)).toEqual([0.8, 1]);
    expect(mostAbsent(rows).map(row => fullName(row.name))).toEqual(['Ana Ríos']);
  });
});

describe('Notas', () => {
  const score = (name: string, course: string, value: number, period = 'I Bimestre') => ({ name, grade: '1ro Primaria', course, period, score: value });
  const assigned = (course: string, grade = '1ro Primaria', year = 'y') => ({
    id: course, isActive: true, academicYearId: year, course: { id: course, name: course }, section: { id: 's', name: 'A', grade },
    teacher: { id: 't', user: { firstName: 'Carla', lastName: 'Ruiz' } },
  }) as AssignmentItem;

  it('arma el consolidado del periodo: desaprueba menos de 11', () => {
    const [sheet] = gradeSheets(report(
      score('Ana Ríos', 'Matemática', 10), score('Ana Ríos', 'Arte', 11), score('Iris Paz', 'Arte', 15), score('Iris Paz', 'Arte', 5, 'II Bimestre'),
    ), 'I Bimestre', PUPILS, [assigned('Arte'), assigned('Inglés'), assigned('Danza', '5to Primaria'), assigned('Música', '1ro Primaria', 'otro')], 'y');
    expect(sheet.courses).toEqual([{ name: 'Arte', average: 13, failed: 0 }, { name: 'Matemática', average: 10, failed: 1 }]);
    const ana = sheet.rows.find(row => row.pupil?.id === 'ana')!;
    expect(ana).toMatchObject({ scores: [11, 10], average: 10.5, failed: [{ course: 'Matemática', score: 10 }] });
    // Una nota que falta no cuenta como cero.
    expect(sheet.rows.find(row => row !== ana)).toMatchObject({ scores: [15, null], average: 15, failed: [] });
    expect(sheet.missing).toEqual(['Inglés (Carla Ruiz)']);
  });

  it('reconoce al alumno aunque el curso figure en otro grado, si nadie más se llama igual', () => {
    const of = (pupils: typeof PUPILS) => gradeSheets(report(score('Luis Peña', 'Arte', 12)), 'I Bimestre', pupils, [], 'y')[0].rows[0].pupil?.id;
    expect(of(PUPILS)).toBe('luis');
    expect(of(pupilsOf([LUIS, enrollment('otro', 'Luis', 'Peña', '5to Primaria')], []))).toBeUndefined();
  });
});

describe('Carga de los profesores', () => {
  const slot = (day: string, startTime: string, endTime: string) => ({ day, startTime, endTime });
  const course = (id: string, name: string, grade: string, section: string, ...schedule: object[]) => ({
    academicYearId: 'y', course: { id, name, schedule }, section: { name: section, grade },
  });

  it('suma horas sin contar dos veces un curso con dos secciones y avisa de los cruces', () => {
    const teachers = [{
      id: 't', user: { firstName: 'Carla', lastName: 'Ruiz' }, assignments: [
        course('a', 'Arte', '3ro Primaria', 'A', slot('Lunes', '08:00', '09:30')),
        course('a', 'Arte', '3ro Primaria', 'B', slot('Lunes', '08:00', '09:30')),
        course('b', 'Arte', '5to Primaria', 'A', slot('Lunes', '09:00', '10:00')),
        course('c', 'Danza', '5to Primaria', 'A'),
        { ...course('d', 'Música', '1ro Primaria', 'A', slot('Martes', '08:00', '12:00')), academicYearId: 'anterior' },
      ],
    }] as unknown as TeacherItem[];
    const [load] = teacherLoads(teachers, 'y');
    expect(load).toMatchObject({ count: 3, minutes: 150, unscheduled: 1, courses: ['Arte (3ro y 5to Primaria)', 'Danza (5to Primaria)'] });
    expect(load.clashes).toHaveLength(1);
    expect(load.clashes[0]).toContain('Arte en 3ro Primaria y Arte en 5to Primaria');
  });
});
