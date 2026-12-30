import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AsistenciaIngresoComponent } from './asistencia-ingreso.component';

function montar(scan: (code: string) => unknown) {
  TestBed.configureTestingModule({
    imports: [AsistenciaIngresoComponent],
    providers: [
      provideRouter([]),
      { provide: AdminService, useValue: { scanCampusAttendance: scan, getCampusAttendance: () => of({ records: [] }) } },
    ],
  });
  const c = TestBed.createComponent(AsistenciaIngresoComponent).componentInstance;
  c.readerReady.set(true);
  return c;
}

describe('Lector de carnets', () => {
  afterEach(() => vi.useRealTimers());

  it('registra todos los carnets aunque lleguen mientras se guarda el anterior', () => {
    const pedidos: { code: string; res: Subject<unknown> }[] = [];
    const c = montar((code) => {
      const res = new Subject<unknown>();
      pedidos.push({ code, res });
      return res;
    });
    ['s1', 's2', 's2', 's1', 's3'].forEach((code) => c.submitCode(code));
    expect(pedidos.map((p) => p.code)).toEqual(['s1']);

    for (let i = 0; i < 3; i++) pedidos[i].res.next({ status: 'PRESENT', student: {} });
    expect(pedidos.map((p) => p.code)).toEqual(['s1', 's2', 's3']);
  });

  it('sin conexión reintenta y dice qué carnet faltó, en vez de culpar al carnet', () => {
    vi.useFakeTimers();
    const c = montar(() => throwError(() => ({ status: 0 })));
    c.submitCode('s2026001');
    vi.advanceTimersByTime(5000);
    expect(c.error()).toContain('Sin conexión: el ingreso de s2026001 no se registró');
  });

  it('muestra el motivo de la API cuando el carnet no vale y sigue con el siguiente', () => {
    const vistos: string[] = [];
    const c = montar((code) => {
      vistos.push(code);
      return code === 'malo'
        ? throwError(() => ({ status: 404, error: { error: { message: 'No hay un alumno con ese código' } } }))
        : of({ status: 'PRESENT', student: {} });
    });
    c.submitCode('malo');
    expect(c.error()).toBe('No hay un alumno con ese código');
    c.submitCode('s1');
    expect(vistos).toEqual(['malo', 's1']);
  });
});
