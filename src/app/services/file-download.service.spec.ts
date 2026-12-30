import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FileDownloadService } from './file-download.service';

describe('FileDownloadService', () => {
  let nombre = '';

  beforeEach(() => {
    nombre = '';
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      nombre = this.download;
    });
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });
  afterEach(() => vi.restoreAllMocks());

  it('pide el archivo con HttpClient (así viaja la sesión) y lo guarda con su nombre', () => {
    TestBed.inject(FileDownloadService).save('/api/recibo', 'recibo marzo').subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/recibo').flush(new Blob(['x'], { type: 'application/pdf' }));
    expect(nombre).toBe('recibo marzo.pdf');
  });

  it.each([[403, 'No tienes permiso'], [404, 'ya no está disponible'], [500, 'No se pudo descargar']])(
    'explica el fallo %s sin guardar nada',
    (status, texto) => {
      let mensaje = '';
      TestBed.inject(FileDownloadService).save('/api/x', 'x.pdf').subscribe({ error: (e: Error) => (mensaje = e.message) });
      TestBed.inject(HttpTestingController).expectOne('/api/x').flush(new Blob(['{}']), { status, statusText: 'Error' });
      expect(mensaje).toContain(texto);
      expect(nombre).toBe('');
    },
  );
});
