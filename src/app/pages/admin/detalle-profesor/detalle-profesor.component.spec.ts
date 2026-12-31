import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { DetalleProfesorComponent } from './detalle-profesor.component';

const seccion = (id: string, name: string, grade: string) => ({ id, name, grade, academicYear: { id: 'y26' } });
const curso = (id: string, name: string, grade: string) => ({ id, name, grade, code: id, status: 'ACTIVE' });

const HORARIO = [
  { day: 'Martes', startTime: '10:00', endTime: '11:30' },
  { day: 'Martes', startTime: '08:00', endTime: '09:30' },
  { day: 'Sábado', startTime: '09:00', endTime: '10:00' },
];

function montar() {
  const asignados: { courseId: string; sectionId?: string }[] = [];
  TestBed.configureTestingModule({
    imports: [DetalleProfesorComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 't1' }) } } },
      {
        provide: AdminService,
        useValue: {
          getTeacher: () => of({ id: 't1', status: 'activo', user: { id: 'u1', firstName: 'Eva', lastName: 'Paz', email: 'eva@prueba.test' } }),
          getTeacherActiveCourses: () => of([
            { id: 'as0', courseId: 'c0', course: { ...curso('c0', 'Arte', '1ro Secundaria'), schedule: HORARIO }, section: seccion('secA', 'A', '1ro Secundaria'), academicYear: { name: '2026' } },
          ]),
          getAllCourses: () => of({ data: [
            curso('c1', 'Historia', '1ro Secundaria'), curso('c2', 'Inglés', '2do Secundaria'), curso('c3', 'Física', '5to Secundaria'),
          ] }),
          getSections: () => of({ data: [
            seccion('secA', 'A', '1ro Secundaria'), seccion('secB', 'B', '1ro Secundaria'), seccion('sec2', 'A', '2do Secundaria'),
          ] }),
          getAcademicYears: () => of([{ id: 'y26', status: 'ACTIVE' }]),
          assignCourseToTeacher: (_t: string, dto: { courseId: string; sectionId?: string }) => { asignados.push(dto); return of({}); },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(DetalleProfesorComponent);
  const c = fixture.componentInstance;
  fixture.detectChanges();
  const abrir = (courseId: string) => { c.openAssignCourseModal(); c.selectedCourseId = courseId; fixture.detectChanges(); };
  const texto = () => fixture.nativeElement.textContent as string;
  return { c, fixture, abrir, texto, asignados };
}

describe('Ficha del profesor', () => {
  it('pinta la ficha de un profesor con cursos', () => {
    const { texto } = montar();
    expect(texto()).toContain('Arte');
    expect(texto()).toContain('1ro Secundaria A');
    expect(texto()).toContain('Cursos 2026');
  });

  it('arma su semana en orden de hora; el sábado solo sale porque tiene clases', () => {
    const { fixture } = montar();
    const dias = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.week section')].map(dia => [
      dia.querySelector('h3')!.textContent, ...[...dia.querySelectorAll('time')].map(hora => hora.textContent),
    ]);
    expect(dias).toEqual([
      ['Lunes'], ['Martes', '08:00 a 09:30', '10:00 a 11:30'], ['Miércoles'], ['Jueves'], ['Viernes'], ['Sábado', '09:00 a 10:00'],
    ]);
  });

  it('pide la sección si el grado tiene varias y asigna la elegida', () => {
    const { c, fixture, abrir, texto, asignados } = montar();
    abrir('c1');
    c.assignCourse();
    fixture.detectChanges();
    expect(texto()).toContain('Este grado tiene varias secciones');
    expect(asignados).toEqual([]);
    c.selectedSectionId = 'secB';
    c.assignCourse();
    expect(asignados).toEqual([{ courseId: 'c1', sectionId: 'secB', academicYearId: 'y26' }]);
  });

  it('con una sola sección la usa sin preguntar', () => {
    const { c, abrir, asignados } = montar();
    abrir('c2');
    c.assignCourse();
    expect(asignados[0].sectionId).toBe('sec2');
  });

  it('nunca asigna a la sección de otro grado', () => {
    const { c, fixture, abrir, texto, asignados } = montar();
    abrir('c3');
    c.assignCourse();
    fixture.detectChanges();
    expect(asignados).toEqual([]);
    expect(texto()).toContain('no tiene secciones');
  });
});
