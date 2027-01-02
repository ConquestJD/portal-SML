import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { EstudiantesComponent } from './estudiantes.component';

const alumno = (id: string, firstName: string, lastName: string, extra: object = {}) => ({
  id, code: `s-${id}`, dni: `7000000${id}`, status: 'activo', grade: '3ro Primaria', enrollmentKind: 'active',
  user: { id: `u${id}`, firstName, lastName }, tuition: { overdueCount: 0, overdueMonths: [] as string[], currentMonth: 'Mayo 2026' }, ...extra,
});

const ALUMNOS = [
  alumno('1', 'Ana', 'Quispe', { tuition: { overdueCount: 2, overdueMonths: ['Marzo 2026', 'Abril 2026'], currentMonth: 'Mayo 2026' } }),
  alumno('2', 'Bruno', 'Ñahui', { grade: '1ro Secundaria', enrollmentKind: 'late' }),
  alumno('3', 'Carla', 'Díaz', { enrollmentKind: 'none' }),
  alumno('4', 'Diego', 'Arias', { enrollmentKind: 'withdrawn' }),
  alumno('5', 'Elsa', 'Rojas', { status: 'suspendido', suspendReason: 'Traslado en trámite' }),
];

function montar(api: Record<string, unknown> = {}) {
  const servicio = {
    getAcademicYears: () => of([{ id: 'y26', status: 'ACTIVE' }]),
    getAllStudents: vi.fn(() => of({ data: ALUMNOS, meta: { academicYear: { name: '2026' } } })),
    patchStudentAccountStatus: vi.fn((id: string) => of({ ...ALUMNOS.find(a => a.id === id), status: 'suspendido', suspendReason: 'Prueba' })),
    deleteStudent: vi.fn(() => of(undefined)),
    ...api,
  };
  TestBed.configureTestingModule({
    imports: [EstudiantesComponent],
    providers: [provideRouter([]), { provide: AdminService, useValue: servicio }],
  });
  const fixture = TestBed.createComponent(EstudiantesComponent);
  fixture.detectChanges();
  const html = fixture.nativeElement as HTMLElement;
  const boton = (texto: string, dentro: ParentNode = html) =>
    [...dentro.querySelectorAll('button')].find(b => b.textContent!.includes(texto))!;
  const pulsar = (texto: string, dentro?: ParentNode) => { boton(texto, dentro).click(); fixture.detectChanges(); };
  const nombres = () => [...html.querySelectorAll('.row .name')].map(n => n.textContent!.trim());
  const fila = (apellido: string) => [...html.querySelectorAll('.row')].find(r => r.textContent!.includes(apellido))!;
  const escribir = (campo: string, valor: string) => {
    const e = html.querySelector<HTMLInputElement>(campo)!;
    e.value = valor;
    e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
  };
  return { fixture, html, servicio, pulsar, nombres, fila, escribir };
}

describe('Lista de estudiantes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('pide los alumnos del año vigente y los agrupa por grado, en orden de apellido', () => {
    const { html, servicio, nombres } = montar();
    expect(servicio.getAllStudents).toHaveBeenCalledWith({ academicYearId: 'y26' });
    expect([...html.querySelectorAll('.group th')].map(g => g.textContent!.trim().split('  ')[0].split(' ').slice(0, 2).join(' ')))
      .toEqual(['3ro Primaria', '1ro Secundaria', 'Sin matrícula']);
    expect(nombres()).toEqual(['Arias, Diego', 'Quispe, Ana', 'Rojas, Elsa', 'Ñahui, Bruno', 'Díaz, Carla']);
    expect(html.textContent).toContain('3 matriculados en 2026');
  });

  it('dice qué meses debe y lleva a sus pagos', () => {
    const { fila } = montar();
    const enlace = fila('Quispe').querySelector<HTMLAnchorElement>('a[href="/admin/estudiantes/1?tab=pagos"]')!;
    expect(enlace.textContent).toBe('2 meses de retraso');
    const meses = fila('Quispe').querySelector('admin-months')!;
    expect(meses.getAttribute('aria-label')).toBe('Pensiones en retraso: marzo, abril');
    expect([...meses.children].map(mes => mes.className)).toEqual(['late', 'late', 'clear', ...Array(7).fill('next')]);
    expect(fila('Díaz').querySelector('a[href="/admin/matricula"]')).toBeTruthy();
  });

  it('la tarjeta sigue a la fila elegida y, si un filtro la quita, pasa a la primera', () => {
    const { fixture, html, fila, pulsar } = montar();
    const tarjeta = () => html.querySelector('admin-record-card h2')?.textContent;
    expect(tarjeta()).toBe('Diego Arias');
    (fila('Quispe') as HTMLElement).click();
    fixture.detectChanges();
    expect(tarjeta()).toBe('Ana Quispe');
    expect(html.querySelector('.desk__card')!.textContent).toContain('2 meses de retraso: marzo, abril');
    pulsar('Cuenta suspendida');
    expect(tarjeta()).toBe('Elsa Rojas');
  });

  it('cada vista muestra a quienes dice, y su número sigue a la búsqueda', () => {
    const { html, nombres, pulsar, escribir } = montar();
    pulsar('Pensiones en retraso');
    expect(nombres()).toEqual(['Quispe, Ana']);
    pulsar('Sin matrícula');
    expect(nombres()).toEqual(['Díaz, Carla']);
    pulsar('Retirados');
    expect(nombres()).toEqual(['Arias, Diego']);
    pulsar('Cuenta suspendida');
    expect(nombres()).toEqual(['Rojas, Elsa']);

    pulsar('Todos');
    escribir('#student-query', 'nahui');
    expect(nombres()).toEqual(['Ñahui, Bruno']);
    expect([...html.querySelectorAll('.views__count')].map(n => n.textContent!.trim())).toEqual(['1', '0', '1', '0', '0', '0']);
    pulsar('Quitar filtros');
    expect(nombres()).toHaveLength(5);
  });

  it('filtra por un nivel entero o por un grado', () => {
    const { nombres, escribir } = montar();
    escribir('#student-grade', 'Secundaria');
    expect(nombres()).toEqual(['Ñahui, Bruno']);
    escribir('#student-grade', '3ro Primaria');
    expect(nombres()).toHaveLength(3);
  });

  it('no suspende sin un motivo', async () => {
    const { fixture, html, servicio, fila, pulsar, escribir } = montar();
    pulsar('Suspender cuenta', fila('Quispe'));
    const ventana = html.querySelector('dialog')!;
    pulsar('Suspender cuenta', ventana);
    expect(ventana.textContent).toContain('Escribe el motivo.');
    expect(servicio.patchStudentAccountStatus).not.toHaveBeenCalled();

    await fixture.whenStable();
    escribir('#suspend-reason', 'Prueba');
    pulsar('Suspender cuenta', ventana);
    expect(servicio.patchStudentAccountStatus).toHaveBeenCalledWith('1', 'SUSPENDED', 'Prueba');
    expect(html.querySelector('dialog')).toBeNull();
    expect(fila('Quispe').textContent).toContain('Cuenta suspendida: Prueba');
    expect(fila('Quispe').textContent).toContain('2 meses de retraso');
  });

  it('elimina solo si se confirma', () => {
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { servicio, fila, pulsar, nombres } = montar();
    pulsar('Eliminar', fila('Quispe'));
    expect(servicio.deleteStudent).not.toHaveBeenCalled();
    preguntar.mockReturnValue(true);
    pulsar('Eliminar', fila('Quispe'));
    expect(servicio.deleteStudent).toHaveBeenCalledWith('1');
    expect(nombres()).not.toContain('Quispe, Ana');
  });

  it('un fallo no parece una lista vacía', () => {
    const { html } = montar({ getAllStudents: () => throwError(() => new Error()) });
    expect(html.querySelector('[role=alert]')?.textContent).toContain('No se pudo cargar la lista');
    expect(html.textContent).not.toContain('Todavía no hay estudiantes');
  });
});
