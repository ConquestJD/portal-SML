import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { defer, of, throwError } from 'rxjs';
import { TeacherService } from '../../../services/teacher.service';
import { CalificarExamenComponent } from './calificar-examen.component';

describe('Notas de un examen', () => {
  const examen = { id: 'e1', maxScore: 20, scores: [{ studentId: 'a1', score: 15 }] };
  const sinNotas = { ...examen, scores: [] as { studentId: string; score: number }[] };
  const api = {
    getCourse: () => of({ course: { name: 'Mate' } }),
    getExam: vi.fn(),
    getStudentsInCourse: () => of(['a1', 'a2'].map((id) => ({ id, user: { firstName: 'Alumno', lastName: id } }))),
    saveExamScores: vi.fn(),
    deleteExamScore: vi.fn(),
  };

  function pantalla() {
    vi.clearAllMocks();
    api.getExam.mockReturnValueOnce(of(examen)).mockReturnValue(of(sinNotas));
    api.saveExamScores.mockReturnValue(of(sinNotas));
    api.deleteExamScore.mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [CalificarExamenComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => (k === 'examId' ? 'e1' : 'c1') } } } },
        { provide: TeacherService, useValue: api },
      ],
    });
    const fixture = TestBed.createComponent(CalificarExamenComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => vi.unstubAllGlobals());

  it('borra la nota vaciada solo si el profesor confirma', () => {
    const c = pantalla();
    const ask = vi.fn(() => false);
    vi.stubGlobal('confirm', ask);

    c.setDraftScore('a1', '');
    expect(c.dirty()).toBe(true);
    c.saveScores();
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('Alumno a1'));
    expect(api.deleteExamScore).not.toHaveBeenCalled();

    ask.mockReturnValue(true);
    c.saveScores();
    expect(api.deleteExamScore).toHaveBeenCalledWith('c1', 'e1', 'a1');
    expect(api.saveExamScores).not.toHaveBeenCalled();
    expect(c.periodInput('a1')).toBe('');
    expect(c.success()).toBe('Notas del examen guardadas.');
  });

  it('guarda las demás notas en el mismo paso y sin preguntar si no se borra nada', () => {
    const c = pantalla();
    const ask = vi.fn(() => true);
    vi.stubGlobal('confirm', ask);

    c.setDraftScore('a2', '12');
    c.saveScores();
    expect(ask).not.toHaveBeenCalled();
    expect(api.deleteExamScore).not.toHaveBeenCalled();
    expect(api.saveExamScores).toHaveBeenCalledWith('c1', 'e1', {
      records: [{ studentId: 'a1', score: 15 }, { studentId: 'a2', score: 12 }],
    });
  });

  it('si el borrado falla, muestra el motivo y no guarda el resto', () => {
    const c = pantalla();
    vi.stubGlobal('confirm', () => true);
    api.deleteExamScore.mockReturnValue(throwError(() => ({ error: { error: { message: 'Sin permiso' } } })));
    const enviado = vi.fn(() => of(sinNotas));
    api.saveExamScores.mockReturnValue(defer(enviado));

    c.setDraftScore('a1', '');
    c.setDraftScore('a2', '12');
    c.saveScores();
    expect(c.error()).toBe('Sin permiso');
    expect(enviado).not.toHaveBeenCalled();
    expect(c.saving()).toBe(false);
    expect(c.draftScores()['a2']).toBe('12');
  });
});
