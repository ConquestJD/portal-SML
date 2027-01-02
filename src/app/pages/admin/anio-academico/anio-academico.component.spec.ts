import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AnioAcademicoComponent } from './anio-academico.component';

describe('Abrir un año académico', () => {
  const actual = { id: 'y26', name: '2026', startDate: '2026-03-01T00:00:00.000Z', endDate: '2026-12-20T00:00:00.000Z', status: 'ACTIVE' };
  const api = { getAcademicYearPeriods: () => of([]), createAcademicYear: vi.fn(), updateAcademicYear: vi.fn() };

  function pantalla() {
    vi.clearAllMocks();
    TestBed.configureTestingModule({ imports: [AnioAcademicoComponent], providers: [provideRouter([]), { provide: AdminService, useValue: api }] });
    const fixture = TestBed.createComponent(AnioAcademicoComponent);
    fixture.componentRef.setInput('years', [actual]);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('pregunta antes de activar otro año y muestra el motivo si falla', () => {
    const c = pantalla().componentInstance;
    const ask = vi.fn(() => false);
    vi.stubGlobal('confirm', ask);
    c.createNewYear();
    c.save();
    expect(c.error()).toContain('Completa');

    c.formData.set({ name: '2027', startDate: '2027-03-01', endDate: '2027-02-01', status: 'UPCOMING' });
    c.save();
    expect(c.error()).toContain('después del inicio');

    c.formData.set({ name: '2027', startDate: '2027-03-01', endDate: '2027-12-20', status: 'ACTIVE' });
    c.save();
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('2027'));
    expect(api.createAcademicYear).not.toHaveBeenCalled();

    ask.mockReturnValue(true);
    api.createAcademicYear.mockReturnValue(throwError(() => ({ error: { error: { message: 'Fecha inválida' } } })));
    c.save();
    expect(c.error()).toBe('Fecha inválida');
    expect(c.showForm()).toBe(true);
  });

  it('al editar rellena las fechas y avisa si el colegio queda sin año activo', () => {
    const fixture = pantalla();
    const c = fixture.componentInstance;
    const ask = vi.fn(() => true);
    vi.stubGlobal('confirm', ask);
    api.updateAcademicYear.mockReturnValue(of(actual));
    c.editYear(actual);
    expect(c.formData().startDate).toBe('2026-03-01');
    c.save();
    expect(ask).not.toHaveBeenCalled();

    c.editYear(actual);
    c.update('status', 'CLOSED');
    c.save();
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('sin año activo'));
    expect(fixture.nativeElement.textContent).toContain('1 de marzo al 20 de diciembre');
  });
});
