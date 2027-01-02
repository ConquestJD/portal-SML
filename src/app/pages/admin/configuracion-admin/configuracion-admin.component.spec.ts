import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminService, SchoolSettings } from '../../../services/admin.service';
import { ConfiguracionAdminComponent } from './configuracion-admin.component';

describe('Configuración', () => {
  const admin = {
    getAcademicYears: vi.fn(), getAcademicYearPeriods: vi.fn(), getSettings: vi.fn(), updateSettings: vi.fn(), getReport: vi.fn(), getAllCourses: vi.fn(),
  };
  const subject = (id: string, name: string, codePrefix: string) => ({ id, name, codePrefix, color: '#003366', coverKey: 'general', levels: ['primaria'] });
  let saved: SchoolSettings['subjects'];

  function open(vista = ''): ComponentFixture<ConfiguracionAdminComponent> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), { provide: AdminService, useValue: admin },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(vista ? { vista } : {}) } } },
      ],
    });
    const fixture = TestBed.createComponent(ConfiguracionAdminComponent);
    fixture.detectChanges();
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<unknown>, selector = '*') => (fixture.nativeElement.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  function press(fixture: ComponentFixture<unknown>, label: string) {
    const button = [...fixture.nativeElement.querySelectorAll('button')].filter((b: HTMLElement) => b.textContent!.includes(label)).pop() as HTMLElement;
    button.click();
    fixture.detectChanges();
  }
  async function write(fixture: ComponentFixture<unknown>, selector: string, value: string) {
    await fixture.whenStable();
    const field = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
    HTMLDialogElement.prototype.close ??= function () { this.open = false; };
    saved = [subject('arte', 'Arte', 'ART'), subject('ingles', 'Inglés', 'ING')] as SchoolSettings['subjects'];
    admin.getAcademicYears.mockReturnValue(of([{ id: 'y', name: '2026', status: 'ACTIVE', startDate: '2026-03-01', endDate: '2026-12-20', _count: { enrollments: 3 } }]));
    admin.getAcademicYearPeriods.mockReturnValue(of([]));
    admin.getSettings.mockImplementation(() => of({ monthlyTuitionAmount: 250, subjects: saved }));
    admin.getReport.mockReturnValue(of({ groups: [{ label: '', rows: [{ status: 'Pendiente', amount: 'S/ 250.00' }, { status: 'Pagado', amount: 'S/ 250.00' }] }] }));
    admin.getAllCourses.mockReturnValue(of({ data: [] }));
    admin.updateSettings.mockImplementation((change: Partial<SchoolSettings>) => {
      saved = change.subjects ?? saved;
      return of({ monthlyTuitionAmount: change.monthlyTuitionAmount ?? 250, subjects: saved, updatedPending: 1 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('si no se puede cargar no muestra valores supuestos', () => {
    admin.getSettings.mockReturnValue(throwError(() => new Error('sin red')));
    const fixture = open('pension');
    expect(text(fixture, '.page')).toContain('No se pudo cargar');
    expect(fixture.nativeElement.querySelector('.views, input')).toBeNull();
  });

  it('cada pestaña dice el valor vigente', () => {
    expect(text(open(), '.views')).toMatch(/2026 Año escolar S\/\s250 Pensión mensual 2 Materias/);
  });

  it('cambia la pensión solo después de confirmar, con las cuotas que cambian', async () => {
    const ask = vi.fn(() => false);
    vi.stubGlobal('confirm', ask);
    const fixture = open('pension');
    await write(fixture, '#fee-amount', '280');
    press(fixture, 'Cambiar pensión');
    expect(ask).toHaveBeenCalledWith(expect.stringMatching(/250.*280.*La cuota por cobrar pasa/));
    expect(admin.updateSettings).not.toHaveBeenCalled();

    ask.mockReturnValue(true);
    press(fixture, 'Cambiar pensión');
    expect(admin.updateSettings).toHaveBeenCalledWith({ monthlyTuitionAmount: 280, applyToPending: true });
    expect(text(fixture, '.views')).toContain('280');
  });

  it('una materia nueva no pisa a la que antes se llamaba igual', async () => {
    saved[0] = { ...saved[0], name: 'Artes visuales' };
    const fixture = open('materias');
    press(fixture, 'Nueva materia');
    await write(fixture, '#subject-name', 'Arte');
    await write(fixture, '#subject-code', 'art');
    press(fixture, 'Agregar materia');
    expect(text(fixture, '#subject-code-error')).toContain('Artes visuales');
    expect(admin.updateSettings).not.toHaveBeenCalled();

    await write(fixture, '#subject-code', 'ar2');
    press(fixture, 'Agregar materia');
    expect(saved.map(({ id, name, codePrefix }) => [id, name, codePrefix])).toEqual([
      ['arte', 'Artes visuales', 'ART'], ['ingles', 'Inglés', 'ING'], ['arte-2', 'Arte', 'AR2'],
    ]);
  });

  it('deja quitar una materia, pero no la última', () => {
    vi.stubGlobal('confirm', () => true);
    const fixture = open('materias');
    press(fixture, 'Quitar');
    expect(saved.map(({ name }) => name)).toEqual(['Arte']);
    expect([...fixture.nativeElement.querySelectorAll('button')].some((b: HTMLElement) => b.textContent!.includes('Quitar'))).toBe(false);
  });
});
