import { attendanceByYear, gradesByYear, paymentsByYear } from './detalle-estudiante.data';

const nota = (curso: string, periodo: number, score: number, academicYearId = 'y26') => ({
  score, teacherAssignmentId: `${academicYearId}-${curso}`,
  period: { id: `${academicYearId}-${periodo}`, name: `${periodo} Bimestre`, order: periodo, academicYearId },
  teacherAssignment: { course: { name: curso } },
});

describe('Datos de la ficha del estudiante', () => {
  it('ordena las notas por bimestre y no promedia un año con otro', () => {
    const [actual, anterior] = gradesByYear(
      [nota('Arte', 2, 16), nota('Arte', 1, 12), nota('Comunicación', 2, 15), nota('Arte', 1, 20, 'y25')],
      [{ id: 'a', status: 'ACTIVE', academicYear: { id: 'y26', name: '2026' } }, { id: 'b', status: 'COMPLETED', academicYear: { id: 'y25', name: '2025' } }],
    );
    expect(actual).toEqual({
      year: '2026', periods: ['1 Bimestre', '2 Bimestre'],
      courses: [{ name: 'Arte', scores: [12, 16], average: 14 }, { name: 'Comunicación', scores: [null, 15], average: 15 }],
      low: 0,
    });
    expect(anterior.year).toBe('2025');
    expect(anterior.courses[0].average).toBe(20);
  });

  it('cuenta los cursos con promedio desaprobatorio: 11 ya aprueba', () => {
    const [year] = gradesByYear([nota('Arte', 1, 11), nota('Inglés', 1, 10), nota('Ciencia', 1, 8), nota('Ciencia', 2, 16)], []);
    expect(year.low).toBe(1);
  });

  it('una tardanza es asistir; una falta justificada se cuenta aparte', () => {
    const [year] = attendanceByYear(['PRESENT', 'LATE', 'ABSENT', 'JUSTIFIED', 'PRESENT'].map((status, i) => ({ id: `${i}`, status, date: '2026-05-04' })));
    expect(year).toMatchObject({ attended: 3, late: 1, absent: 1, justified: 1 });
    expect(year.incidents.map(row => row.label)).toEqual(['Tardanza', 'Falta', 'Falta justificada']);
  });

  it('separa lo que está en retraso de lo que todavía no vence', () => {
    const pago = (id: string, status: string, dueDate?: string) => ({ id, concept: id, amount: 250, status, dueDate });
    const [year, sinFecha] = paymentsByYear([
      pago('abril', 'OVERDUE', '2026-04-05T17:00:00Z'), pago('marzo', 'PAID', '2026-03-05T17:00:00Z'),
      pago('mayo', 'PENDING', '2026-05-05T17:00:00Z'), pago('junio', 'CANCELLED', '2026-06-05T17:00:00Z'), pago('matrícula', 'PAID'),
    ]);
    expect(year).toMatchObject({ year: '2026', overdue: 250, overdueCount: 1, paid: 250, upcoming: 250 });
    expect(year.payments.map(p => p.id)).toEqual(['marzo', 'abril', 'mayo', 'junio']);
    expect(sinFecha.year).toBe('');
  });
});
