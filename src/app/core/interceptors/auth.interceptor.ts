import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { getAccessToken, getRefreshToken, updateTokens } from '../auth/session-storage';

interface RefreshResponse {
  success: boolean;
  data: { accessToken: string; refreshToken: string };
}

const PUBLIC_PATHS = ['/auth/login', '/auth/refresh-token', '/auth/forgot-password'];

/** Renovación en curso. Todas las peticiones que reciben 401 a la vez esperan a esta misma. */
let refreshInFlight: Observable<string> | null = null;

function withToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) });
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (typeof window === 'undefined') return next(req);

  // El token solo viaja a nuestra API, nunca a otros dominios.
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  if (PUBLIC_PATHS.some((path) => req.url.includes(path))) return next(req);

  const http = inject(HttpClient);
  const auth = inject(AuthService);
  const sentToken = getAccessToken();

  return next(sentToken ? withToken(req, sentToken) : req).pipe(
    catchError((error: unknown) => {
      const expired = error instanceof HttpErrorResponse && error.status === 401;
      if (!expired || req.url.includes('/auth/logout')) return throwError(() => error);

      // Otra petición (u otra pestaña) pudo renovar el token mientras esta iba en camino.
      const current = getAccessToken();
      const token$ = current && current !== sentToken ? of(current) : refreshAccessToken(http, auth);

      // Si el reintento falla, el error llega a la pantalla: no es motivo para cerrar la sesión.
      return token$.pipe(switchMap((token) => next(withToken(req, token))));
    }),
  );
};

function refreshAccessToken(http: HttpClient, auth: AuthService): Observable<string> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    auth.expireSession();
    return throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Sesión caducada' }));
  }

  refreshInFlight = http
    .post<RefreshResponse>(`${environment.apiUrl}/auth/refresh-token`, { refreshToken })
    .pipe(
      map(({ data }) => {
        // Se cerró la sesión mientras se renovaba: no hay que revivirla.
        if (getRefreshToken() !== refreshToken) {
          throw new HttpErrorResponse({ status: 401, statusText: 'Sesión cerrada' });
        }
        updateTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      }),
      catchError((error: unknown) => {
        const rejected = error instanceof HttpErrorResponse && [400, 401, 403].includes(error.status);
        if (rejected) {
          const latest = getRefreshToken();
          const access = getAccessToken();
          // Con "Recordarme", otra pestaña pudo usar antes este mismo refresh token.
          if (latest && access && latest !== refreshToken) return of(access);
          auth.expireSession();
        }
        // Sin red o con el servidor caído se conserva la sesión para reintentar después.
        return throwError(() => error);
      }),
      finalize(() => (refreshInFlight = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

  return refreshInFlight;
}
