import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { authInterceptor } from '../interceptors/auth.interceptor';

@Component({ template: '' })
class Vacio {}

const api = environment.apiUrl;
const usuario = (extra = {}) => ({
  id: 'u1', username: 'ana', email: 'ana@prueba.test', firstName: 'Ana', lastName: 'P',
  role: { name: 'ADMIN' }, status: 'ACTIVE', ...extra,
});

describe('Sesión', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;

  function arrancar() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Vacio }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  }

  function entrar(recordar: boolean, extra = {}) {
    auth.login('ana', 'clave-larga', recordar).subscribe();
    backend.expectOne(`${api}/auth/login`).flush({
      success: true, data: { accessToken: 'a1', refreshToken: 'r1', user: usuario(extra) },
    });
  }

  const rechazar = (url: string) =>
    backend.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
  const renovar = () =>
    backend.expectOne(`${api}/auth/refresh-token`).flush({
      success: true, data: { accessToken: 'a2', refreshToken: 'r2' },
    });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    arrancar();
  });

  it('sin "Recordarme" no deja nada en localStorage y se pierde al cerrar el navegador', () => {
    entrar(false);
    expect(localStorage.length).toBe(0);
    expect(auth.isLoggedIn()).toBe(true);

    arrancar();
    expect(auth.isLoggedIn()).toBe(true); // recargar la página conserva la sesión

    sessionStorage.clear();
    arrancar();
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('con "Recordarme" sobrevive al cierre del navegador', () => {
    entrar(true);
    sessionStorage.clear();
    arrancar();
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.user()?.role).toBe('admin');
  });

  it('descarta el refresh token que versiones anteriores guardaban sin permiso', () => {
    localStorage.setItem('rememberMe', 'false');
    localStorage.setItem('refreshToken', 'viejo');
    localStorage.setItem('currentUser', JSON.stringify({ id: 'x' }));
    arrancar();
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it('renueva una sola vez aunque caduquen varias peticiones a la vez', () => {
    entrar(false);
    const ok: string[] = [];
    http.get(`${api}/uno`).subscribe(() => ok.push('uno'));
    http.get(`${api}/dos`).subscribe(() => ok.push('dos'));
    rechazar(`${api}/uno`);
    rechazar(`${api}/dos`);
    renovar();
    for (const url of [`${api}/uno`, `${api}/dos`]) {
      const retry = backend.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer a2');
      retry.flush({});
    }
    expect(ok).toEqual(['uno', 'dos']);
    expect(localStorage.length).toBe(0);
  });

  it('un error 500 después de renovar llega a la pantalla sin cerrar la sesión', () => {
    entrar(false);
    let status = 0;
    http.get(`${api}/cursos`).subscribe({ error: (e) => (status = e.status) });
    rechazar(`${api}/cursos`);
    renovar();
    backend.expectOne(`${api}/cursos`).flush({}, { status: 500, statusText: 'Error' });
    expect(status).toBe(500);
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('si la renovación se rechaza, avisa a todas las peticiones y borra la sesión entera', () => {
    entrar(true);
    let errores = 0;
    http.get(`${api}/uno`).subscribe({ error: () => errores++ });
    http.get(`${api}/dos`).subscribe({ error: () => errores++ });
    rechazar(`${api}/uno`);
    rechazar(`${api}/dos`);
    rechazar(`${api}/auth/refresh-token`);
    expect(errores).toBe(2);
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it('un corte de red al renovar no cierra la sesión', () => {
    entrar(false);
    http.get(`${api}/uno`).subscribe({ error: () => {} });
    rechazar(`${api}/uno`);
    backend.expectOne(`${api}/auth/refresh-token`).error(new ProgressEvent('error'));
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('no envía el token a otros dominios', () => {
    entrar(false);
    http.get('https://otro.example/archivo').subscribe();
    expect(backend.expectOne('https://otro.example/archivo').request.headers.has('Authorization')).toBe(false);
  });

  it('entrar con otra cuenta no arrastra la sesión anterior', () => {
    entrar(false);
    entrar(true, { id: 'u2', username: 'luis' });
    expect(sessionStorage.length).toBe(0);
    expect(auth.user()?.id).toBe('u2');
  });

  it('tras cambiar la contraseña inicial sigue dentro y con el mismo modo de sesión', () => {
    entrar(false, { mustChangePassword: true });
    expect(auth.homeUrl()).toBe('/cambiar-contrasena');
    auth.changePassword('70000001', 'caballo-azul').subscribe();
    backend.expectOne(`${api}/auth/change-password`).flush({ success: true });
    const login = backend.expectOne(`${api}/auth/login`);
    expect(login.request.body).toEqual({ username: 'ana', password: 'caballo-azul' });
    login.flush({ success: true, data: { accessToken: 'a3', refreshToken: 'r3', user: usuario() } });
    expect(auth.homeUrl()).toBe('/admin/dashboard');
    expect(auth.getAccessToken()).toBe('a3');
    expect(localStorage.length).toBe(0);
    expect(TestBed.inject(Router)).toBeTruthy();
  });
});
