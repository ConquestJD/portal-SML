import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthService, UserRole } from '../../services/auth.service';

@Component({ template: '<ng-content />' })
class Pantalla {}

const INICIO: Record<UserRole, string> = {
  estudiante: '/dashboard', profesor: '/profesor/dashboard', admin: '/admin/dashboard', padre: '/padre/dashboard',
};

/** Rutas reales con sus guards, pero sin cargar las pantallas. */
function sinPantallas(list: Route[]): Route[] {
  return list.map(({ loadComponent, children, ...route }) => ({
    ...route,
    ...(loadComponent && !children ? { component: Pantalla } : {}),
    ...(children ? { children: sinPantallas(children) } : {}),
  }));
}

async function visitar(url: string, role: UserRole | null, mustChangePassword = false): Promise<string> {
  const user = signal(role ? { role, mustChangePassword } : null);
  TestBed.configureTestingModule({
    providers: [
      provideRouter(sinPantallas(routes)),
      {
        provide: AuthService,
        useValue: {
          user,
          isLoggedIn: () => !!user(),
          homeUrl: () => (!role ? '/login' : mustChangePassword ? '/cambiar-contrasena' : INICIO[role]),
        },
      },
    ],
  });
  await RouterTestingHarness.create(url);
  return TestBed.inject(Router).url;
}

const hijas = routes.flatMap((r) => r.children ?? []).filter((r) => r.loadComponent).map((r) => r.path ?? '');
const conIds = (path: string) => '/' + path.replace(/:\w+/g, '1');

describe('Protección de rutas', () => {
  it('sin sesión todo lleva al login', async () => {
    expect(await visitar('/admin/dashboard', null)).toBe('/login');
  });

  it('un estudiante no abre pantallas de administración, ni por las rutas antiguas', async () => {
    expect(await visitar('/admin/usuarios', 'estudiante')).toBe('/dashboard');
  });

  it('un padre no abre las del profesor y un admin no abre las del estudiante', async () => {
    expect(await visitar('/profesor/cursos/1', 'padre')).toBe('/padre/dashboard');
    TestBed.resetTestingModule();
    expect(await visitar('/cursos/1', 'admin')).toBe('/admin/dashboard');
  });

  it('con la contraseña inicial solo se puede cambiarla', async () => {
    expect(await visitar('/dashboard', 'estudiante', true)).toBe('/cambiar-contrasena');
  });

  it('con sesión iniciada el login lleva al inicio', async () => {
    expect(await visitar('/login', 'profesor')).toBe('/profesor/dashboard');
  });

  it('cada rol sigue abriendo todas sus pantallas', async () => {
    expect(hijas.length).toBeGreaterThan(50);
    for (const path of hijas) {
      const prefijo = path.split('/')[0];
      const role = (['admin', 'profesor', 'padre'].includes(prefijo) ? prefijo : 'estudiante') as UserRole;
      TestBed.resetTestingModule();
      expect(await visitar(conIds(path), role)).toBe(conIds(path));
    }
  });
});
