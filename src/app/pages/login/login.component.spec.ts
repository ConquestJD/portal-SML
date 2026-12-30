import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LoginComponent } from './login.component';

@Component({ template: '' })
class Vacio {}

const url = `${environment.apiUrl}/auth/login`;

describe('Pantalla de inicio de sesión', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let backend: HttpTestingController;
  let page: HTMLElement;

  const $ = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector)!;
  const pulsar = async (selector: string) => {
    $(selector).click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const escribir = (id: string, value: string) => {
    const input = $<HTMLInputElement>(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const enviar = async (usuario = 'ana', clave = 'clave-larga') => {
    escribir('username', usuario);
    escribir('password', clave);
    await pulsar('button[type=submit]');
  };

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([{ path: '**', component: Vacio }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LoginComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => backend.verify());

  it('cada campo tiene su etiqueta y el escudo tiene texto alternativo', () => {
    expect($('label[for=username]').textContent).toContain('Usuario');
    expect($('label[for=password]').textContent).toContain('Contraseña');
    expect($<HTMLImageElement>('.login__crest').alt).toContain('Santa María Laura');
    expect(page.querySelectorAll('h1')).toHaveLength(1);
  });

  it('muestra y vuelve a ocultar la contraseña', async () => {
    const campo = $<HTMLInputElement>('#password');
    expect(campo.type).toBe('password');
    await pulsar('[aria-label="Mostrar contraseña"]');
    expect(campo.type).toBe('text');
    await pulsar('[aria-label="Ocultar contraseña"]');
    expect(campo.type).toBe('password');
  });

  it('con los campos vacíos señala los errores y no llama al servidor', async () => {
    await pulsar('button[type=submit]');
    expect($('#username-error').textContent).toContain('obligatorio');
    expect($('#password-error').textContent).toContain('obligatoria');
    expect($('#username').getAttribute('aria-describedby')).toBe('username-error');
    expect($('#password').getAttribute('aria-invalid')).toBe('true');
    backend.expectNone(url);
  });

  it('mientras espera bloquea el envío y, si falla, enseña el mensaje del servidor', async () => {
    await enviar();
    const boton = $<HTMLButtonElement>('button[type=submit]');
    expect(boton.disabled).toBe(true);
    expect(boton.textContent).toContain('Ingresando');

    backend.expectOne(url).flush(
      { error: { message: 'Usuario o contraseña incorrectos' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    fixture.detectChanges();
    expect(boton.disabled).toBe(false);
    expect($('.sml-notice[role=alert]').textContent).toContain('Usuario o contraseña incorrectos');
  });

  it('«¿Olvidaste tu contraseña?» explica a quién acudir', async () => {
    await pulsar('.sml-link');
    expect($('.sml-notice[role=status]').textContent).toContain('contacta al administrador');
  });

  it.each([
    ['STUDENT', false, '/dashboard'],
    ['TEACHER', false, '/profesor/dashboard'],
    ['ADMIN', false, '/admin/dashboard'],
    ['PARENT', false, '/padre/dashboard'],
    ['STUDENT', true, '/cambiar-contrasena'],
  ])('%s (contraseña inicial: %s) entra en %s', async (rol, inicial, destino) => {
    await pulsar('input[type=checkbox]');
    await enviar();
    const peticion = backend.expectOne(url);
    expect(peticion.request.body).toEqual({ username: 'ana', password: 'clave-larga' });
    peticion.flush({
      success: true,
      data: {
        accessToken: 'a1', refreshToken: 'r1',
        user: {
          id: 'u1', username: 'ana', email: 'ana@prueba.test', firstName: 'Ana', lastName: 'P',
          role: { name: rol }, status: 'ACTIVE', mustChangePassword: inicial,
        },
      },
    });
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(destino);
    expect(localStorage.length).toBeGreaterThan(0); // «Recordarme» marcado
  });
});
