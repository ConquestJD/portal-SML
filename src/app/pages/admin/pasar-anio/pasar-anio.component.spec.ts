import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { defer, of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { PasarAnioComponent } from './pasar-anio.component';

const y26 = { id: 'y26', name: '2026', startDate: '2026-03-01T00:00:00.000Z', endDate: '2026-12-20T00:00:00.000Z', status: 'CLOSED' };
const y27 = { id: 'y27', name: '2027', startDate: '2027-03-01T00:00:00.000Z', endDate: '2027-12-20T00:00:00.000Z', status: 'ACTIVE' };

const matricula = (id: string, grade: string, extra: Record<string, unknown> = {}, year = y26) => ({
  id: `m-${year.name}-${id}`, status: 'ACTIVE', academicYear: year,
  student: { id, studentCode: `s-${id}`, status: 'ACTIVE', user: { firstName: id, lastName: 'Ruiz' } },
  section: { id: `sec-${grade}`, name: 'A', grade }, ...extra,
});

describe('Pasar alumnos de año', () => {
  let calls: string[];
  let old: ReturnType<typeof matricula>[];
  let current: ReturnType<typeof matricula>[];
  let years: typeof y26[];
  let assignments: unknown[];
  let fail: (call: string) => unknown;
  const ask = vi.fn((_: string) => true);

  /** Anota la llamada al enviarse de verdad, no al crearla. */
  const send = (call: string, value: unknown = {}) => defer(() => {
    calls.push(call);
    const error = fail(call);
    return error ? throwError(() => error) : of(value);
  });

  const api = {
    getAcademicYears: () => of(years),
    getReport: () => of({ groups: [{ label: '', rows: [{ status: 'Pendiente', amount: 'S/ 250.00' }] }] }),
    getAllEnrollments: ({ year }: { year: string }) => of({ data: year === '2026' ? old : current }),
    getSections: () => of({ data: [{ id: 'ya-existe', name: 'A', grade: '6to Primaria' }] }),
    getAllTeacherAssignments: () => of({ data: assignments }),
    createSection: (d: { grade: string; name: string; level: string }) => send(`sección ${d.grade} ${d.name} ${d.level}`, { id: `n-${d.grade}` }),
    createEnrollment: (d: { studentId: string; sectionId: string; academicYearId: string }) => send(`matricular ${d.studentId} ${d.sectionId} ${d.academicYearId}`),
    updateEnrollment: (id: string, d: { status: string }) => send(`${id} ${d.status}`),
    updateStudent: (id: string, d: { grade: string }) => send(`ficha ${id} ${d.grade}`),
    updateTeacherAssignment: (id: string, d: { isActive: boolean }) => send(`curso ${id} ${d.isActive}`),
    getStudentPayments: (id: string) => send(`pagos ${id}`, [
      { id: 'vencida', category: 'pension', status: 'OVERDUE', dueDate: '2026-04-05T12:00:00.000Z' },
      { id: 'pendiente', category: 'pension', status: 'PENDING', dueDate: '2026-12-05T12:00:00.000Z' },
      { id: 'pagada', category: 'pension', status: 'PAID', dueDate: '2026-03-05T12:00:00.000Z' },
      { id: 'uniforme', category: 'otro', status: 'PENDING', dueDate: '2026-04-05T12:00:00.000Z' },
      { id: 'nueva', category: 'pension', status: 'PENDING', dueDate: '2027-03-05T12:00:00.000Z' },
    ]),
    updateStudentPayment: (s: string, p: string, status: string) => send(`pago ${s} ${p} ${status}`),
  };

  function pantalla() {
    TestBed.configureTestingModule({
      imports: [PasarAnioComponent],
      providers: [provideRouter([]), { provide: AdminService, useValue: api }],
    });
    const fixture = TestBed.createComponent(PasarAnioComponent);
    fixture.detectChanges();
    return { c: fixture.componentInstance, texto: () => { fixture.detectChanges(); return fixture.nativeElement.textContent as string; } };
  }

  const destino = (c: PasarAnioComponent) => Object.fromEntries(c.rows().map(r => [r.studentId, r.destination]));

  beforeEach(() => {
    calls = []; old = []; current = []; assignments = []; years = [y27, y26]; fail = () => null;
    ask.mockClear(); ask.mockReturnValue(true);
    vi.stubGlobal('confirm', ask);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('propone el grado siguiente y deja sin decidir lo dudoso', () => {
    old = [
      matricula('ana', '3ro Primaria'), matricula('beto', '5to Secundaria'), matricula('caro', '3ro'),
      matricula('dani', '1ro Primaria', { student: { id: 'dani', studentCode: 's', status: 'SUSPENDED', user: { firstName: 'Dani', lastName: 'Ruiz' } } }),
      matricula('eva', '2do Primaria', { status: 'COMPLETED' }),
    ];
    const { c, texto } = pantalla();
    expect(destino(c)).toEqual({ ana: '4to Primaria', beto: 'EGRESA', caro: '', dani: '' });
    expect(texto()).toContain('Cuenta suspendida');
    expect(c.pending().length).toBe(2);
  });

  it('matricula antes de cerrar el año viejo, lo cierra como completado y crea cada sección una vez', async () => {
    old = [matricula('ana', '3ro Primaria'), matricula('beto', '3ro Primaria'), matricula('caro', '5to Primaria')];
    const { c, texto } = pantalla();
    await c.run();
    expect(calls).toEqual([
      'sección 4to Primaria A Primaria',
      'matricular ana n-4to Primaria y27', 'm-2026-ana COMPLETED',
      'matricular beto n-4to Primaria y27', 'm-2026-beto COMPLETED',
      'matricular caro ya-existe y27', 'm-2026-caro COMPLETED',
    ]);
    expect(texto()).toMatch(/3 pasaron a 2027/);
  });

  it('anula solo las pensiones sin pagar del año viejo, y solo si se marca', async () => {
    old = [matricula('ana', '3ro Primaria')];
    const { c } = pantalla();
    c.cancelFees.set(true);
    await c.run();
    expect(calls.filter(x => x.startsWith('pago '))).toEqual(['pago ana vencida CANCELLED', 'pago ana pendiente CANCELLED']);
    expect(calls.at(-1)).toBe('m-2026-ana COMPLETED');
    expect(ask.mock.calls[0][0]).toContain('Se anulan');

    calls = [];
    c.cancelFees.set(false);
    await c.run();
    expect(calls.some(x => x.startsWith('pago'))).toBe(false);
    expect(ask.mock.calls[1][0]).toContain('se siguen debiendo');
  });

  it('saca de las listas a quien egresa o se retira, sin matricularlo', async () => {
    old = [matricula('ana', '5to Secundaria'), matricula('beto', '2do Primaria')];
    const { c } = pantalla();
    c.choose('m-2026-beto', 'SE_RETIRA');
    await c.run();
    expect(calls).toEqual(['ficha beto Retirado', 'm-2026-beto WITHDRAWN', 'ficha ana Egresado', 'm-2026-ana COMPLETED']);
  });

  it('no vuelve a matricular a quien quedó a medias y nunca lo retira', async () => {
    old = [matricula('ana', '3ro Primaria')];
    current = [matricula('ana', '4to Primaria', {}, y27)];
    const { c, texto } = pantalla();
    expect(texto()).toContain('solo falta cerrar 2026');
    await c.run();
    expect(calls).toEqual(['m-2026-ana COMPLETED']);
  });

  it('quita solo los cursos activos del año viejo', async () => {
    assignments = [
      { id: 'a26', isActive: true, academicYearId: 'y26', course: { name: 'Arte' } },
      { id: 'b26', isActive: true, academicYearId: null, section: { academicYearId: 'y26' }, course: { name: 'Historia' } },
      { id: 'viejo', isActive: false, academicYearId: 'y26' },
      { id: 'a27', isActive: true, academicYearId: 'y27' },
    ];
    const { c } = pantalla();
    await c.run();
    expect(calls).toEqual(['curso a26 false', 'curso b26 false']);
    c.removeCourses.set(false);
    expect(c.canRun()).toBe(false);
  });

  it('si falla un alumno sigue con los demás y dice cuál falló; sin conexión se detiene', async () => {
    old = [matricula('ana', '3ro Primaria'), matricula('beto', '5to Primaria')];
    fail = call => call.startsWith('matricular ana') ? { status: 409, error: { error: { message: 'Ya tiene matrícula' } } } : null;
    const { c, texto } = pantalla();
    await c.run();
    expect(calls).not.toContain('m-2026-ana COMPLETED');
    expect(calls).toContain('m-2026-beto COMPLETED');
    expect(texto()).toContain('Ruiz, ana: Ya tiene matrícula');

    calls = [];
    fail = () => ({ status: 0 });
    await c.run();
    expect(calls.length).toBe(1);
    expect(c.running()).toBe(false);
    expect(texto()).toContain('Se detuvo antes de terminar');
  });

  it('si falla, lo elegido a mano sigue elegido', async () => {
    old = [matricula('ana', '3ro Primaria'), matricula('beto', '3ro Primaria')];
    fail = call => call.startsWith('matricular ana') ? { status: 500 } : null;
    const { c } = pantalla();
    c.choose('m-2026-ana', '3ro Primaria');
    await c.run();
    expect(destino(c)['ana']).toBe('3ro Primaria');
  });

  it('agrupa por grado y deja a la vista a quien se acaba de cambiar', () => {
    old = [matricula('ana', '3ro Primaria'), matricula('beto', '3ro Primaria'), matricula('caro', '3ro')];
    const { c, texto } = pantalla();
    c.choose('m-2026-beto', '3ro Primaria');
    expect(texto()).not.toMatch(/secci[oó]n/i);
    expect(texto()).toMatch(/3ro Primaria\s*1 pasa a 4to Primaria,\s*1 repite/);
    [...document.querySelectorAll('.views button')].find(b => b.textContent!.includes('Por decidir'))!.dispatchEvent(new Event('click'));
    expect(texto()).not.toContain('Ruiz, ana');
    c.choose('m-2026-caro', '4to Primaria');
    expect(texto()).toContain('Ruiz, caro');
  });

  it('no hace nada sin confirmar ni sin un año nuevo activo', async () => {
    old = [matricula('ana', '3ro Primaria')];
    ask.mockReturnValue(false);
    const { c } = pantalla();
    await c.run();
    expect(calls).toEqual([]);

    TestBed.resetTestingModule();
    years = [{ ...y26, status: 'ACTIVE' }];
    const otra = pantalla();
    expect(otra.texto()).toContain('Primero activa el año nuevo');
    await otra.c.run();
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
