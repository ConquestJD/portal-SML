import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { defer, of } from 'rxjs';
import { AnnouncementService } from '../../../services/announcement.service';
import { FileDownloadService } from '../../../services/file-download.service';
import { TeacherService } from '../../../services/teacher.service';
import { CursoDetalleProfesorComponent } from './curso-detalle-profesor.component';

describe('Notas por bimestre', () => {
  const nota = (id: string, studentId: string, periodId: string, score: number) =>
    ({ id, score, student: { id: studentId }, period: { id: periodId, name: periodId } });
  // Se anota al suscribirse, que es cuando HttpClient envía la petición.
  const orden: string[] = [];
  const api = {
    deleteGrade: vi.fn((_c: string, id: string) => defer(() => { orden.push(`borra ${id}`); return of({}); })),
    saveGradesBulk: vi.fn((_c: string, dto: { periodId: string }) => defer(() => { orden.push(`guarda ${dto.periodId}`); return of([nota('g2', 'a2', 'p1', 11)]); })),
    getGrades: vi.fn(() => of([])),
  };

  function pantalla() {
    vi.clearAllMocks();
    orden.length = 0;
    TestBed.configureTestingModule({
      providers: [
        CursoDetalleProfesorComponent,
        { provide: TeacherService, useValue: api },
        { provide: AnnouncementService, useValue: {} },
        { provide: FileDownloadService, useValue: {} },
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: {} },
      ],
    });
    const c = TestBed.inject(CursoDetalleProfesorComponent);
    c.courseId.set('c1');
    c.students.set(['a1', 'a2'].map((id) => ({ id, code: id, name: `Alumno ${id}` })) as never);
    c.periods.set([{ id: 'p1', name: 'I Bimestre' }]);
    c.grades.set([nota('g1', 'a1', 'p1', 15)] as never);
    return c;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('borra la nota vaciada, guarda las otras y pide confirmación', () => {
    const c = pantalla();
    const ask = vi.fn(() => true);
    vi.stubGlobal('confirm', ask);
    c.setCellScore('a1', 'p1', '');
    c.setCellScore('a2', 'p1', '11');
    c.saveGradebook();
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('Alumno a1 (I Bimestre)'));
    expect(orden).toEqual(['borra g1', 'guarda p1']);
    expect(c.cellInput('a1', 'p1')).toBe('');
    expect(c.cellInput('a2', 'p1')).toBe('11');
  });

  it('si solo se borra, vuelve a leer las notas; si se cancela, no toca nada', () => {
    const c = pantalla();
    vi.stubGlobal('confirm', () => false);
    c.setCellScore('a1', 'p1', '');
    c.saveGradebook();
    expect(api.deleteGrade).not.toHaveBeenCalled();
    expect(c.gradebookDirty()).toBe(true);

    vi.stubGlobal('confirm', () => true);
    c.saveGradebook();
    expect(api.deleteGrade).toHaveBeenCalledWith('c1', 'g1');
    expect(api.saveGradesBulk).not.toHaveBeenCalled();
    expect(c.grades()).toEqual([]);
  });
});
