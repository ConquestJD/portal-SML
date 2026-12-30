import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TeacherService } from '../../../services/teacher.service';
import { MarcarAsistenciaComponent } from './marcar-asistencia.component';

describe('Asistencia del curso', () => {
  it('conserva como justificada una falta que ya lo estaba', () => {
    const saveAttendance = vi.fn(() => of({}));
    const alumno = (id: string) => ({ id, studentCode: id, grade: '1ro', level: 'Primaria', user: { firstName: 'A', lastName: id } });
    TestBed.configureTestingModule({
      imports: [MarcarAsistenciaComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'curso' } } } },
        {
          provide: TeacherService,
          useValue: {
            getCourse: () => of({ course: { name: 'Mate', schedule: [] } }),
            getStudentsInCourse: () => of([alumno('a1'), alumno('a2')]),
            getAttendanceByDate: () => of([
              { studentId: 'a1', status: 'JUSTIFIED', notes: 'Cita médica' },
              { studentId: 'a2', status: 'ABSENT' },
            ]),
            saveAttendance,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MarcarAsistenciaComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.attendanceSummary()).toMatchObject({ absent: 1, justified: 1, unmarked: 0 });

    c.markAllAbsent();
    c.saveAttendance();
    expect(saveAttendance).toHaveBeenCalledWith('curso', [
      expect.objectContaining({ studentId: 'a1', status: 'JUSTIFIED', notes: 'Cita médica' }),
      expect.objectContaining({ studentId: 'a2', status: 'ABSENT' }),
    ]);
    fixture.destroy();
  });
});
