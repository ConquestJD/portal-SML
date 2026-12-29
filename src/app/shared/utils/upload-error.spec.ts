import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DetalleEstudianteComponent } from '../../pages/admin/detalle-estudiante/detalle-estudiante.component';
import { JustificacionesComponent } from '../../pages/padre/justificaciones/justificaciones.component';
import { uploadErrorMessage } from './upload-error';

const MOTIVO = 'No se admite el archivo «notas.exe». Usa PDF, Word o imagen.';
const cuerpo = (message: string) => ({ success: false, error: { code: 'X', message } });
const archivo = new File(['x'], 'notas.exe');

function preparar() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ id: 'st1' }), queryParamMap: convertToParamMap({}) } },
      },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('uploadErrorMessage', () => {
  it.each([
    [400, cuerpo(MOTIVO), MOTIVO],
    [413, cuerpo('El envío supera el tamaño permitido.'), 'El envío supera el tamaño permitido.'],
    [413, cuerpo('File too large'), 'El archivo supera el tamaño permitido.'],
    [413, '<html>413</html>', 'El archivo supera el tamaño permitido.'],
    [400, null, 'genérico'],
    [500, cuerpo('Invalid prisma.user.create() in C:\\app\\dist'), 'genérico'],
    [0, new ProgressEvent('error'), 'genérico'],
  ])('con un %i muestra un texto útil y nunca detalles internos', (status, error, esperado) => {
    expect(uploadErrorMessage({ status, error }, 'genérico')).toBe(esperado);
  });
});

describe('Motivo del rechazo en pantalla', () => {
  it('ficha del alumno: lo muestra en la ventana y lo quita al elegir otro archivo', () => {
    const http = preparar();
    const fixture = TestBed.createComponent(DetalleEstudianteComponent);
    const c = fixture.componentInstance;
    fixture.detectChanges();
    http.match(() => true).forEach((r) => r.flush({
      success: true,
      data: r.request.url.endsWith('/students/st1') ? { id: 'st1', studentCode: 's1', user: { id: 'u1' } } : [],
    }));
    c.selectTab('documentos');
    c.openUploadModal();
    c.selectedFile.set(archivo);
    c.uploadDocument();
    http.expectOne((r) => r.method === 'POST').flush(cuerpo(MOTIVO), { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    const aviso = () => fixture.nativeElement.querySelector('.modal-card [role=alert]')?.textContent;
    expect(aviso()).toContain(MOTIVO);
    expect(c.isUploading()).toBe(false);

    c.onFileSelected({ target: { files: [new File(['x'], 'dni.pdf')] } } as unknown as Event);
    fixture.detectChanges();
    expect(aviso()).toBeUndefined();
  });

  it('justificaciones: lo muestra en el formulario y no reenvía el archivo rechazado', () => {
    const http = preparar();
    const fixture = TestBed.createComponent(JustificacionesComponent);
    const c = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/parent/children'))
      .flush({ success: true, data: [{ student: { id: 'h1', studentCode: 's1', user: { firstName: 'Ana', lastName: 'Paz' } } }] });
    http.expectOne((r) => r.method === 'GET').flush({ success: true, data: [] });

    c.openForm();
    c.formData.set({ reason: 'Cita médica', date: '2026-12-29' });
    c.selectedFile = archivo;
    c.submit();
    http.expectOne((r) => r.method === 'POST').flush(cuerpo(MOTIVO), { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form [role=alert]')?.textContent).toContain(MOTIVO);
    expect(c.formData().reason).toBe('Cita médica');

    c.closeForm();
    c.openForm();
    c.submit();
    const envio = http.expectOne((r) => r.method === 'POST').request.body as FormData;
    expect(envio.has('files')).toBe(false);
  });
});
