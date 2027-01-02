import { AcademicYearItem, CourseItem, ReportResult } from '../../../services/admin.service';
import { PredefinedSubject } from '../../../shared/data/predefined-subjects';
import { calendarOf, coverageOf, feesOf, followingYear, monthsOf, parseAmount, unlistedSubjects, yearsAround } from './configuracion.data';

const year = (name: string, status: string): AcademicYearItem => ({ id: name, name, status, startDate: `${name}-03-01T00:00:00.000Z`, endDate: `${name}-12-20T00:00:00.000Z` });
const subject = { id: 'matematica', name: 'Matemática', codePrefix: 'MAT', color: '#003366', coverKey: 'general', levels: ['primaria'] } as PredefinedSubject;
const course = (name: string, grade: string) => ({ id: name + grade, name, grade }) as CourseItem;

describe('Cálculos de Configuración', () => {
  it('ubica el año anterior y el siguiente al activo, aunque lleguen desordenados', () => {
    const around = yearsAround([year('2027', 'UPCOMING'), year('2025', 'CLOSED'), year('2026', 'ACTIVE')]);
    expect([around.previous?.name, around.active?.name, around.next?.name]).toEqual(['2025', '2026', '2027']);
    expect(yearsAround([year('2025', 'CLOSED')])).toEqual({ active: null, previous: null, next: null });
  });

  it('propone el año siguiente con las mismas fechas', () => {
    expect(followingYear(year('2026', 'ACTIVE'), '2026-12-31')).toEqual({ name: '2027', startDate: '2027-03-01', endDate: '2027-12-20' });
    expect(followingYear(null, '2027-01-08').startDate).toBe('2027-03-01');
  });

  it('dice qué bimestre está en curso y cuánto falta para el siguiente', () => {
    const period = (id: string, startDate: string, endDate: string) => ({ id, name: id, startDate, endDate, order: 1, academicYearId: '2026' });
    const periods = [period('I', '2026-03-01', '2026-04-30'), period('II', '2026-05-01', '2026-06-30'), period('III', '2026-07-15', '2026-09-30'), period('IV', '2026-10-01', '2026-12-20')];
    const { parts, today } = calendarOf(year('2026', 'ACTIVE'), periods, '2026-05-10');
    expect(parts.map(part => part.state)).toEqual(['done', 'now', 'next', 'next']);
    expect(parts.map(part => part.note)).toEqual(['', 'Termina en 51 días', 'Empieza en 66 días', '']);
    expect(parts[3].from + parts[3].width).toBeCloseTo(100);
    expect(today).toBeGreaterThan(parts[1].from);
    expect(calendarOf(year('2026', 'ACTIVE'), periods, '2026-12-31')).toMatchObject({ today: null, stray: '' });
    expect(calendarOf(year('2027', 'ACTIVE'), periods, '2027-03-05').stray).toBe('2026');
  });

  it('cuenta una cuota por mes del año escolar', () => {
    const months = monthsOf(year('2026', 'ACTIVE'));
    expect(months).toHaveLength(10);
    expect([months[0].name, months[9].name]).toEqual(['marzo', 'diciembre']);
  });

  it('separa las cuotas que cambian de las pagadas y las anuladas', () => {
    const report = { groups: [{ label: '', rows: ['Pagado', 'Pendiente', 'Retraso', 'Omitido'].map(status => ({ status, amount: 'S/ 1,250.50' })) }] } as unknown as ReportResult;
    expect(feesOf([report, report])).toEqual({ open: 4, openTotal: 5002, paid: 2 });
  });

  it('entiende un monto escrito a mano', () => {
    expect(['280', '280,50', ' S/ 280.5 ', '1'].map(parseAmount)).toEqual([280, 280.5, 280.5, 1]);
    expect(['', '0', '0.99', '-5', 'abc', '2.505', '1,250.00'].map(parseAmount)).toEqual(Array(7).fill(null));
  });

  it('dice en qué grados falta la materia y cuáles no están en la lista', () => {
    const courses = ['1ro', '2do', '3ro', '4to'].map(grade => course('matematica', `${grade} Primaria`));
    expect(coverageOf(subject, 'primaria', courses)).toEqual({ taught: true, text: '4 de 6 grados', note: 'Falta en 5to y 6to' });
    expect(coverageOf(subject, 'secundaria', courses)).toEqual({ taught: false, text: 'No se dicta', note: '' });
    const initial = { ...subject, levels: ['inicial'] } as PredefinedSubject;
    expect(coverageOf(initial, 'inicial', [course('Matemática', '4 años')])).toEqual({ taught: true, text: '1 de 3 grados', note: 'Falta en 3 y 5 años' });
    expect(unlistedSubjects([subject], [...courses, course('Robótica', '1ro Primaria'), course('robotica', '2do Primaria')])).toHaveLength(1);
  });
});
