import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { Observable, defer, of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { SubjectCatalogService } from '../../../shared/data/subject-catalog.service';
import { CrearCursoComponent } from './crear-curso.component';

const GRADO = '1ro Secundaria';
const seccion = (id: string, name: string, year = 'y26', grade = GRADO) => ({
  id, name, grade, level: 'Secundaria', capacity: 30, academicYearId: year, academicYear: { id: year, name: year },
});
const secA = seccion('secA', 'A');
const secB = seccion('secB', 'B');
const vieja = seccion('sec25', 'A', 'y25');
const segundo = seccion('sec2', 'A', 'y26', '2do Secundaria');
const asignacion = (id: string, teacher: string, section: ReturnType<typeof seccion>, isActive = true) => ({
  id, isActive, teacher: { id: teacher }, course: { id: 'c1' }, section,
});

function montar(opts: { id?: string; sections?: unknown[]; assignments?: unknown[] }) {
  const calls: string[] = [];
  let sections = opts.sections ?? [secA, secB];
  // Como HttpClient: la petición no sale hasta que alguien se suscribe.
  const log = <T>(text: string, value: T): Observable<T> => defer(() => { calls.push(text); return of(value); });
  const admin = {
    getAllTeachers: () => of({ data: [] }),
    getAllCourses: () => of({ data: [] }),
    getSections: () => of({ data: sections }),
    getAcademicYears: () => of([{ id: 'y25', status: 'CLOSED' }, { id: 'y26', status: 'ACTIVE' }]),
    getCourse: () => of({ id: 'c1', name: 'Matemática', code: 'MAT', level: 'Secundaria', grade: GRADO, schedule: [] }),
    getAllTeacherAssignments: () => of({ data: opts.assignments ?? [] }),
    updateCourse: () => log('guardar', { id: 'c1' }),
    createCourse: () => log('crear', { id: 'c1' }),
    createSection: (dto: { name: string; grade: string }) => log(`sección ${dto.name} ${dto.grade}`, { id: 'nueva' }),
    assignCourseToTeacher: (t: string, dto: { sectionId: string }) => log(`asignar ${t} ${dto.sectionId}`, {}),
    unassignCourseFromTeacher: (t: string, id: string): Observable<unknown> => log(`retirar ${t} ${id}`, {}),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AdminService, useValue: admin },
      { provide: ActivatedRoute, useValue: { params: of(opts.id ? { id: opts.id } : {}) } },
      {
        provide: SubjectCatalogService,
        useValue: { load: () => of([]), findByName: (): unknown => null, findById: (): unknown => null, subjects: (): unknown[] => [] },
      },
    ],
  });
  TestBed.overrideComponent(CrearCursoComponent, { set: { template: '', imports: [] } });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const component = TestBed.createComponent(CrearCursoComponent).componentInstance;
  component.ngOnInit();
  return { component, calls, admin, navigate, setSections: (s: unknown[]) => (sections = s) };
}

const nuevo = (c: CrearCursoComponent) =>
  c.formData.update((d) => ({ ...d, name: 'Arte', code: 'ART', level: 'secundaria', grade: GRADO, teacherId: 't1' }));

describe('Sección al guardar un curso', () => {
  it('guardar sin cambiar docente ni sección no toca la asignación', () => {
    const { component, calls, navigate } = montar({ id: 'c1', assignments: [asignacion('as1', 't1', secB)] });
    expect(component.selectedSectionId()).toBe('secB');
    component.onSubmit();
    expect(calls).toEqual(['guardar']);
    expect(navigate).toHaveBeenCalled();
  });

  it('cambiar de docente conserva la sección B y retira solo esa asignación', () => {
    const { component, calls } = montar({
      id: 'c1', assignments: [asignacion('asB', 't1', secB), asignacion('asA', 't1', secA)],
    });
    component.update('teacherId', 't2');
    component.onSubmit();
    expect(calls).toEqual(['guardar', 'asignar t2 secB', 'retirar t1 asB']);
  });

  it('elegir una sección muestra su docente y no toca la otra', () => {
    const { component, calls } = montar({
      id: 'c1', assignments: [asignacion('asB', 't1', secB), asignacion('asA', 't9', secA)],
    });
    component.selectSection('secA');
    expect(component.formData().teacherId).toBe('t9');
    component.update('teacherId', 't2');
    component.onSubmit();
    expect(calls).toEqual(['guardar', 'asignar t2 secA', 'retirar t9 asA']);
  });

  it('al cambiar de grado retira la asignación del grado anterior', () => {
    const { component, calls } = montar({
      id: 'c1', sections: [secA, secB, segundo], assignments: [asignacion('asB', 't1', secB)],
    });
    component.formData.update((d) => ({ ...d, grade: '2do Secundaria' }));
    component.onSubmit();
    expect(calls).toEqual(['guardar', 'asignar t1 sec2', 'retirar t1 asB']);
  });

  it('no desactiva la asignación de un año anterior ni la abre antes que la vigente', () => {
    const past = montar({ id: 'c1', sections: [vieja, secA], assignments: [asignacion('as25', 't1', vieja)] });
    past.component.onSubmit();
    expect(past.calls).toEqual(['guardar', 'asignar t1 secA']);

    TestBed.resetTestingModule();
    const both = montar({
      id: 'c1', sections: [vieja, secA],
      assignments: [asignacion('as25', 't1', vieja), asignacion('as26', 't2', secA)],
    });
    expect(both.component.formData().teacherId).toBe('t2');
  });

  it('un curso nuevo pide la sección si el grado tiene varias, y no guarda nada a medias', () => {
    const { component, calls } = montar({});
    nuevo(component);
    component.onSubmit();
    expect(component.error()).toContain('varias secciones');
    expect(component.isLoading()).toBe(false);
    expect(calls).toEqual([]);
    component.selectSection('secB');
    component.onSubmit();
    expect(calls).toEqual(['crear', 'asignar t1 secB']);
  });

  it('crea la sección A solo si el grado no tiene ninguna este año', () => {
    const { component, calls } = montar({ sections: [vieja, segundo] });
    nuevo(component);
    component.onSubmit();
    expect(calls).toEqual([`sección A ${GRADO}`, 'crear', 'asignar t1 nueva']);
  });

  it('respeta la sección del curso aunque la lista no hubiera cargado al abrir', () => {
    const { component, calls, setSections } = montar({
      id: 'c1', sections: [], assignments: [asignacion('asB', 't1', secB)],
    });
    setSections([secA, secB]);
    component.update('teacherId', 't2');
    component.onSubmit();
    expect(calls).toEqual(['guardar', 'asignar t2 secB', 'retirar t1 asB']);
  });

  it('si falla retirar al anterior lo avisa, y al reintentar no vuelve a asignar', () => {
    const { component, calls, admin, navigate } = montar({ id: 'c1', assignments: [asignacion('asB', 't1', secB)] });
    const retirar = admin.unassignCourseFromTeacher;
    admin.unassignCourseFromTeacher = () => throwError(() => new Error('500'));
    component.update('teacherId', 't2');
    component.onSubmit();
    expect(component.error()).toContain('no se pudo retirar al anterior');
    expect(navigate).not.toHaveBeenCalled();
    admin.unassignCourseFromTeacher = retirar;
    component.onSubmit();
    expect(calls).toEqual(['guardar', 'asignar t2 secB', 'guardar', 'retirar t1 asB']);
    expect(navigate).toHaveBeenCalled();
  });
});
