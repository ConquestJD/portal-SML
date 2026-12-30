import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminService } from './admin.service';

describe('AdminService: listas completas', () => {
  const alumno = (n: number) => ({ id: `a${n}`, studentCode: `s${n}`, user: { id: `u${n}`, firstName: 'A', lastName: String(n), status: 'ACTIVE' } });

  it('pide todas las páginas, de una en una, y no repite alumnos', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    let ids: string[] = [];
    TestBed.inject(AdminService).getAllStudents({ academicYearId: 'y1' }).subscribe(({ data }) => (ids = data.map((s) => s.id)));

    const responder = (page: number, filas: number[]) => {
      const req = http.expectOne((r) => r.url.endsWith('/students') && r.params.get('page') === String(page));
      expect(req.request.params.get('academicYearId')).toBe('y1');
      req.flush({ success: true, data: filas.map(alumno), meta: { page, pageSize: 100, total: 5, totalPages: 3 } });
    };
    responder(1, [1, 2]);
    http.expectNone((r) => r.params.get('page') === '3');
    responder(2, [2, 3]);
    responder(3, [4, 5]);

    expect(ids).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
    http.verify();
  });
});
