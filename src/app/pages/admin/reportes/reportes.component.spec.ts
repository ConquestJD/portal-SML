import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ReportesComponent } from './reportes.component';

const YEAR = { id: 'y', name: '2026', startDate: '2026-03-01T00:00:00.000Z', endDate: '2026-12-20T00:00:00.000Z', status: 'ACTIVE' };
const report = (...rows: object[]): object => ({ summary: [], columns: [], groups: [{ title: '', rows }] });
const fee = (month: string, status: string) => ({ name: 'Ana Ríos', grade: '1ro Primaria', month: `${month} 2026`, status, amount: 'S/ 250.00' });
const SCHOOL: Record<string, unknown> = {
  '/academic-years': [YEAR],
  '/enrollments': [{ id: 'e', status: 'ACTIVE', section: { name: 'A', grade: '1ro Primaria' }, student: { id: 'ana', firstName: 'Ana', lastName: 'Ríos', studentCode: 's1', user: { firstName: 'Ana', lastName: 'Ríos' } } }],
  '/parents': [{ id: 'p', relationship: 'Madre', user: { firstName: 'Rosa', lastName: 'Luna', phone: '999111222' }, children: [{ studentId: 'ana', student: { id: 'ana' } }] }],
  '/reports/payments': report(fee('Abril', 'Retraso'), fee('Marzo', 'Pagado')),
  '/reports/attendance': report({ name: 'Ana Ríos', grade: '1ro Primaria', present: 8, late: 0, justified: 0, absent: 2 }),
  '/reports/students': report(),
  '/reports/grades': report(),
};

describe('Reportes del administrador', () => {
  function open(params: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params), queryParams: params } } },
      ],
    });
    const fixture = TestBed.createComponent(ReportesComponent);
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
  }

  /** Responde lo pendiente y devuelve las rutas pedidas. `null` hace que la ruta falle. */
  function answer({ fixture, http }: ReturnType<typeof open>, data: Record<string, unknown> = SCHOOL): string[] {
    const asked: string[] = [];
    for (let turn = 0; turn < 5; turn += 1) {
      const requests = http.match(() => true);
      if (!requests.length) break;
      for (const request of requests) {
        const path = new URL(request.request.url, 'http://local').pathname.replace(/^\/api(\/v\d+)?/, '');
        asked.push(path);
        const body = Object.entries(data).find(([route]) => path.endsWith(route))?.[1];
        if (body === null) request.flush({}, { status: 500, statusText: 'Error' });
        else request.flush({ data: body ?? [], meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
      }
      fixture.detectChanges();
    }
    return asked;
  }

  const text = (page: HTMLElement) => page.querySelector('.paper')!.textContent!.replace(/\s+/g, ' ');

  it('abre en quienes deben, con el mes, el monto y a quién llamar', () => {
    const view = open();
    const asked = answer(view);
    expect(text(view.page)).toMatch(/Pensiones en retraso.*250 ?en retraso, de 1 alumno/);
    expect(text(view.page)).toMatch(/Ríos, Ana.*Abril.*S\/ 250.*Rosa Luna/);
    expect(view.page.querySelector<HTMLAnchorElement>('a[href="tel:999111222"]')).not.toBeNull();
    // Esa consulta puede crear matrículas: un reporte no debe usarla.
    expect(asked.some(path => path.endsWith('/students') && !path.includes('/reports'))).toBe(false);
  });

  it('cambiar de vista no vuelve a pedir los datos', () => {
    const view = open();
    answer(view);
    [...view.page.querySelectorAll<HTMLButtonElement>('.options__views button')].find(b => b.textContent!.includes('Cobro por mes'))!.click();
    view.fixture.detectChanges();
    expect(answer(view)).toEqual([]);
    expect(text(view.page)).toContain('Total en soles');
  });

  it('lleva los enlaces antiguos de Matrículas al cuadro de matrícula', () => {
    const view = open({ tab: 'enrollments' });
    answer(view);
    expect(view.page.querySelector('#report-title')!.textContent).toContain('Cuadro de matrícula');
  });

  it('sin datos lo dice y no deja imprimir ni bajar una hoja vacía', () => {
    const view = open({ tab: 'grades' });
    answer(view);
    expect(text(view.page)).toContain('Ningún profesor registró notas todavía');
    expect([...view.page.querySelectorAll<HTMLButtonElement>('.options__actions button')].every(button => button.disabled)).toBe(true);
  });

  it('si falla, permite reintentar', () => {
    const view = open();
    answer(view, { ...SCHOOL, '/reports/payments': null });
    expect(text(view.page)).toContain('No se pudo preparar el reporte');
    [...view.page.querySelectorAll<HTMLButtonElement>('.paper button')].find(b => b.textContent!.includes('Reintentar'))!.click();
    view.fixture.detectChanges();
    answer(view);
    expect(text(view.page)).toContain('Ríos, Ana');
  });
});
