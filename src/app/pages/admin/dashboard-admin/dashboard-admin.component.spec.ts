import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardAdminComponent } from './dashboard-admin.component';

const YEAR = { id: 'y', name: '2026', startDate: '2026-03-01T00:00:00.000Z', endDate: '2026-12-20T00:00:00.000Z', status: 'ACTIVE' };
const row = (id: string, status: string, fullName: string): { id: string; status: string; scannedAt: string | null; student: object } => ({
  id, status, scannedAt: status === 'ABSENT' ? null : '2026-10-14T12:45:00.000Z',
  student: { id, firstName: fullName.split(' ')[0], lastName: fullName.split(' ')[1], fullName, studentCode: id, grade: '1ro Primaria', level: '', photoUrl: null },
});
const report = (...rows: object[]): object => ({ academicYear: '2026', summary: [], columns: [], groups: [{ title: '', rows }] });

function day(date: string, ...roster: ReturnType<typeof row>[]): object {
  const late = roster.filter(r => r.status === 'LATE').length;
  const total = roster.filter(r => r.status !== 'ABSENT').length;
  return { date, lateCutoff: '08:10', present: total - late, late, total, records: [], roster };
}

const SCHOOL_DAY: Record<string, unknown> = {
  '/campus-attendance': day('2026-10-14', row('a', 'PRESENT', 'Ana Ríos'), row('b', 'ABSENT', 'Bruno Peña')),
  '/reports/payments': report(
    { name: 'Bruno Peña', grade: '1ro Primaria', month: 'Marzo 2026', status: 'Retraso', amount: 'S/ 250.00' },
    { name: 'Ana Ríos', grade: '1ro Primaria', month: 'Marzo 2026', status: 'Pagado', amount: 'S/ 250.00' },
  ),
  '/reports/students': report({ name: 'Ana Ríos', status: 'Activo', enrolled: 'Sí' }),
  '/reports/teachers': report({ name: 'Carla Ruiz', status: 'Activo', courses: 1 }),
  '/academic-years': [YEAR],
  '/courses': [{ id: 'c', name: 'Arte', grade: '1ro Primaria' }],
  '/teacher-assignments': [{ id: 't', isActive: true, academicYearId: 'y', course: { id: 'c' }, section: {} }],
  '/dashboard/admin': { recentAnnouncements: [] },
};

describe('Dashboard del administrador', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => vi.useRealTimers());

  /** Responde lo pendiente. `null` en una ruta hace que esa ruta falle. */
  function answer(data: Record<string, unknown>): string[] {
    const requests = TestBed.inject(HttpTestingController).match(() => true);
    return requests.map(request => {
      const path = new URL(request.request.url, 'http://x').pathname.replace('/api/v1', '');
      if (request.cancelled) return path;
      if (data[path] === null) request.flush({}, { status: 500, statusText: 'Error' });
      else request.flush({ success: true, data: data[path] });
      return path;
    });
  }

  function render(changes: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(DashboardAdminComponent);
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    const asked = answer({ ...SCHOOL_DAY, ...changes });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const area = (id: string) => root.querySelector(`[aria-labelledby="${id}"]`)!.textContent!.replace(/\s+/g, ' ');
    return { fixture, root, area, asked };
  }

  it('muestra el día, cuántos ingresaron y quién falta', () => {
    const { root, area } = render();

    expect(root.querySelector('h1')?.textContent).toBe('Miércoles 14 de octubre');
    expect(area('gate-title')).toContain('1 de 2');
    expect(root.querySelector('.people a')?.getAttribute('href')).toBe('/admin/estudiantes/b');
  });

  it('reparte a los alumnos entre a tiempo, tardanza y sin ingreso, sin contar a nadie dos veces', () => {
    const { root } = render({
      '/campus-attendance': day('2026-10-14',
        row('a', 'PRESENT', 'Ana Ríos'), row('b', 'ABSENT', 'Bruno Peña'), row('c', 'LATE', 'Carla Soto'), row('d', 'PRESENT', 'Diego Luna')),
    });
    const legend = root.querySelector('[aria-labelledby="gate-title"] .split__legend')!;
    expect([...legend.children].map(li => li.textContent)).toEqual(['2 a tiempo', '1 con tardanza', '1 sin ingreso']);
  });

  it('dibuja cada mes en proporción al que más cobra y dice sus montos', () => {
    const fee = (month: string, status: string, amount: string) => ({ name: 'Ana Ríos', grade: '1ro Primaria', month: `${month} 2026`, status, amount });
    const { root } = render({
      '/reports/payments': report(fee('Marzo', 'Pagado', 'S/ 300.00'), fee('Marzo', 'Retraso', 'S/ 100.00'), fee('Abril', 'Pendiente', 'S/ 200.00')),
    });
    const months = [...root.querySelectorAll('[aria-labelledby="fees-title"] tbody tr')].map(tr => ({
      name: tr.querySelector('.shares__name')!.textContent,
      share: tr.querySelector<HTMLElement>('.bar')!.style.getPropertyValue('--share'),
      paid: tr.children[2].textContent, late: tr.children[3].textContent,
    }));
    expect(months).toEqual([
      { name: 'Marzo', share: '1', paid: '300', late: '100' },
      { name: 'Abril', share: '0.5', paid: '0', late: '0' },
    ]);
  });

  it('avisa las pensiones en retraso y lleva a los pagos del alumno', () => {
    const { root, area } = render();

    expect(area('fees-title')).toContain('en retraso, de 1 alumno');
    expect(root.querySelector('a[href="/admin/estudiantes/b?tab=pagos"]')).not.toBeNull();
    const links = [...root.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(links).toContain('/admin/reportes?tab=payments&status=OVERDUE');
  });

  it('solo consulta: nunca pide /students, que puede crear matrículas', () => {
    const { asked } = render();

    expect(asked.sort()).toEqual(Object.keys(SCHOOL_DAY).sort());
  });

  it('solo dice que todo está completo cuando lo está', () => {
    expect(render().area('school-title')).toContain('todos los cursos tienen profesor');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });

    const { root, area } = render({ '/teacher-assignments': [] });
    expect(area('school-title')).toContain('1 curso sin profesor');
    expect(area('school-title')).not.toContain('todos los cursos tienen profesor');
    expect(root.querySelector('a[href="/admin/cursos/c/editar"]')?.textContent).toBe('Arte de 1ro Primaria');
  });

  it('fuera del año escolar no cuenta a nadie como ausente', () => {
    const { root, area } = render({ '/campus-attendance': day('2026-12-30', row('b', 'ABSENT', 'Bruno Peña')) });

    expect(area('gate-title')).toContain('Hoy no hay clases. El año escolar 2026 terminó el 20 de diciembre.');
    expect(root.textContent).not.toContain('Quiénes no han ingresado');
    expect(area('school-title')).toContain('Preparar el año siguiente');
  });

  it('si un área falla lo dice ahí, permite reintentar y las demás siguen', () => {
    const { fixture, root, area } = render({ '/reports/payments': null });

    expect(area('fees-title')).toContain('No se pudo cargar');
    expect(area('gate-title')).toContain('1 de 2');

    root.querySelector<HTMLButtonElement>('.failed button')!.click();
    answer(SCHOOL_DAY);
    fixture.detectChanges();
    expect(area('fees-title')).toContain('en retraso');
  });

  it('actualiza el ingreso cada 30 segundos y avisa si se pierde la conexión', () => {
    const { fixture, area } = render();

    vi.advanceTimersByTime(30_000);
    answer({ '/campus-attendance': day('2026-10-14', row('a', 'PRESENT', 'Ana Ríos'), row('b', 'LATE', 'Bruno Peña')) });
    fixture.detectChanges();
    expect(area('gate-title')).toContain('2 de 2');
    expect(area('gate-title')).toContain('Ingresaron todos.');

    vi.advanceTimersByTime(30_000);
    answer({ '/campus-attendance': null });
    fixture.detectChanges();
    expect(area('gate-title')).toContain('Sin conexión');
    expect(area('gate-title')).toContain('2 de 2');
  });

  it('el buscador lleva a la ficha y Escape lo cierra', () => {
    const { fixture, root } = render();
    const input = root.querySelector<HTMLInputElement>('#finder')!;
    input.value = 'pena';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('.finder__list a')?.getAttribute('href')).toBe('/admin/estudiantes/b');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.finder__list')).toBeNull();
    expect(input.value).toBe('');
  });
});
