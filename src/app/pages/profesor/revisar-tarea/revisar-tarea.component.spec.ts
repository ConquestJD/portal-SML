import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TeacherService } from '../../../services/teacher.service';
import { RevisarTareaComponent } from './revisar-tarea.component';

describe('Quitar la nota de una tarea', () => {
  it('pide confirmación, borra solo la calificación y deja volver a calificar', () => {
    const student = { id: 'a1', studentCode: 's1', user: { firstName: 'Ana', lastName: 'Paz' } };
    const fila = { id: 's1', status: 'GRADED', score: 15, feedback: 'Bien', student };
    const deleteSubmissionGrade = vi.fn(() => of({ id: null, status: 'PENDING', score: null, feedback: null, student }));
    TestBed.configureTestingModule({
      imports: [RevisarTareaComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => (k === 'taskId' ? 't1' : 'c1') } } } },
        {
          provide: TeacherService,
          useValue: { getTask: () => of({ id: 't1', title: 'T', maxScore: 20, deliveryType: 'clase' }), getSubmissions: () => of([fila]), deleteSubmissionGrade },
        },
      ],
    });
    const fixture = TestBed.createComponent(RevisarTareaComponent);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.openGradeModal(c.submissions()[0]);
    fixture.detectChanges();
    const boton = () => [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLElement) => b.textContent!.includes('Quitar nota')) as HTMLButtonElement | undefined;

    vi.stubGlobal('confirm', () => false);
    boton()!.click();
    expect(deleteSubmissionGrade).not.toHaveBeenCalled();

    vi.stubGlobal('confirm', () => true);
    boton()!.click();
    vi.unstubAllGlobals();
    expect(deleteSubmissionGrade).toHaveBeenCalledWith('c1', 't1', 's1');
    expect(c.submissions()[0].score).toBeNull();
    expect(c.showGradingModal()).toBe(false);

    c.openGradeModal(c.submissions()[0]);
    fixture.detectChanges();
    expect(c.showGradingModal()).toBe(true);
    expect(boton()).toBeUndefined();
  });
});
