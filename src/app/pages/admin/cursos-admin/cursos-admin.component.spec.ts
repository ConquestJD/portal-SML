import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { CursosAdminComponent } from './cursos-admin.component';

const course = (id: string, name: string, grade: string, schedule: object[] = []) => ({ id, name, code: id.toUpperCase(), grade, schedule, color: '' });
const COURSES = [
  course('mat', 'Matemática', '1ro Primaria', [{ day: 'Lunes', startTime: '08:00', endTime: '09:30' }]),
  course('art', 'Arte', '1ro Primaria'),
  course('ing', 'Inglés', '2do Secundaria', [{ day: 'Martes', startTime: '08:00', endTime: '09:00' }]),
];
const assignment = (courseId: string, academicYearId: string) => ({
  id: `${courseId}-${academicYearId}`, isActive: true, academicYearId, course: { id: courseId, name: '' },
  section: { id: 's', name: 'A', grade: '' }, teacher: { id: 't', user: { firstName: 'Carla', lastName: 'Ruiz' } },
});

describe('Lista de cursos', () => {
  const admin = {
    getAllCourses: vi.fn(), getAllTeacherAssignments: vi.fn(), getAcademicYears: vi.fn(), deleteCourse: vi.fn(), getSettings: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    admin.getAllCourses.mockReturnValue(of({ data: COURSES }));
    // El profesor de Inglés es del año pasado: este año el curso no tiene.
    admin.getAllTeacherAssignments.mockReturnValue(of({ data: [assignment('mat', 'y'), assignment('ing', 'anterior')] }));
    admin.getAcademicYears.mockReturnValue(of([{ id: 'y', name: '2026', status: 'ACTIVE', startDate: '2026-03-01', endDate: '2026-12-20' }]));
    admin.getSettings.mockReturnValue(of({ monthlyTuitionAmount: 250, subjects: [] }));
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AdminService, useValue: admin }] });
  });

  afterEach(() => vi.restoreAllMocks());

  function open() {
    const fixture = TestBed.createComponent(CursosAdminComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const click = (label: string) => {
      [...page.querySelectorAll<HTMLButtonElement>('button')]
        .find(button => (button.getAttribute('aria-label') ?? button.textContent!).replace(/\s+/g, ' ').includes(label))!.click();
      fixture.detectChanges();
    };
    return { page, click };
  }

  it('avisa qué cursos no tienen profesor este año', () => {
    const { page, click } = open();
    click('Sin profesor');
    const text = page.textContent!;
    expect(text).toContain('Inglés');
    expect(text).toContain('Arte');
    expect(text).not.toContain('Carla Ruiz');
  });

  it('solo elimina un curso si se confirma', () => {
    const { page, click } = open();
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    admin.deleteCourse.mockReturnValue(of(null));
    click('Acciones para Arte');
    click('Eliminar');
    expect(admin.deleteCourse).not.toHaveBeenCalled();
    click('Acciones para Arte');
    click('Eliminar');
    expect(ask.mock.calls[0][0]).toContain('Arte de 1ro Primaria');
    expect(admin.deleteCourse).toHaveBeenCalledExactlyOnceWith('art');
    expect(page.textContent).toContain('Se eliminó Arte de 1ro Primaria.');
  });

  it('si no carga, lo dice y permite reintentar', () => {
    admin.getAllCourses.mockReturnValueOnce(throwError(() => new Error('sin red')));
    const { page, click } = open();
    click('Reintentar');
    expect(page.textContent).toContain('Matemática');
  });
});
