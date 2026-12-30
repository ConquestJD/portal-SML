import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

const EXTENSION_BY_TYPE: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Descargas de la API. Con `window.open` la petición sale sin la sesión y la API la rechaza;
 * por aquí el interceptor añade el token. Si algo falla, el error trae un texto para mostrar.
 */
@Injectable({ providedIn: 'root' })
export class FileDownloadService {
  private readonly http = inject(HttpClient);

  save(url: string, name: string): Observable<void> {
    return this.http.get(url, { responseType: 'blob' }).pipe(
      map((blob) => saveBlob(blob, withExtension(name, blob.type))),
      catchError((err: unknown) => throwError(() => new Error(describeFailure(err)))),
    );
  }
}

function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Algunos navegadores empiezan a leer el archivo después del clic.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function withExtension(name: string, type: string): string {
  const base = name.trim() || 'archivo';
  return /\.[a-z0-9]{2,5}$/i.test(base) ? base : base + (EXTENSION_BY_TYPE[type] ?? '');
}

function describeFailure(err: unknown): string {
  switch ((err as { status?: number } | null)?.status) {
    case 401: return 'Tu sesión terminó. Vuelve a entrar para descargar el archivo.';
    case 403: return 'No tienes permiso para descargar este archivo.';
    case 404: return 'Este archivo ya no está disponible.';
    default: return 'No se pudo descargar el archivo. Revisa tu conexión y vuelve a intentarlo.';
  }
}
