import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { FileDownloadService } from '../../../services/file-download.service';
import { DetalleEstudianteComponent } from './detalle-estudiante.component';

describe('Ficha del alumno', () => {
  afterEach(() => vi.restoreAllMocks());

  function montar() {
    const api = {
      unlinkParent: vi.fn(() => of(undefined)),
      deleteStudentDocument: vi.fn(() => of(undefined)),
      getStudentParents: () => of([]),
      getStudentDocuments: () => of([]),
    };
    TestBed.configureTestingModule({
      imports: [DetalleEstudianteComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: {} },
        { provide: AdminService, useValue: api },
        { provide: FileDownloadService, useValue: {} },
      ],
    });
    return { c: TestBed.createComponent(DetalleEstudianteComponent).componentInstance, api };
  }

  it('no quita a un apoderado ni borra un documento si se cancela', () => {
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { c, api } = montar();
    c.removeParent({ id: 'p1', name: 'Rosa' });
    c.deleteDocument({ id: 'd1', name: 'dni.pdf' });
    expect(preguntar).toHaveBeenCalledTimes(2);
    expect(api.unlinkParent).not.toHaveBeenCalled();
    expect(api.deleteStudentDocument).not.toHaveBeenCalled();
  });

  it('sigue adelante al confirmar', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { c, api } = montar();
    c.removeParent({ id: 'p1', name: 'Rosa' });
    c.deleteDocument({ id: 'd1', name: 'dni.pdf' });
    expect(api.unlinkParent).toHaveBeenCalledWith(expect.anything(), 'p1');
    expect(api.deleteStudentDocument).toHaveBeenCalledWith(expect.anything(), 'd1');
  });
});
