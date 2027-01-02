import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, UserRole } from '../../../services/auth.service';
import { NavBadgesService } from '../../../services/nav-badges.service';
import { NavbarComponent } from '../navbar/navbar.component';

const ROUTES: Record<UserRole, string[]> = {
  admin: [
    '/admin/dashboard',
    '/admin/estudiantes',
    '/admin/profesores',
    '/admin/padres',
    '/admin/administradores',
    '/admin/cursos',
    '/admin/reportes',
    '/admin/carnets',
    '/admin/asistencia-ingreso',
  ],
  profesor: [
    '/profesor/dashboard',
    '/profesor/actividad',
    '/profesor/cursos',
    '/profesor/comunicados',
    '/profesor/mensajeria',
  ],
  estudiante: ['/dashboard', '/actividad', '/cursos', '/comunicados'],
  padre: [
    '/padre/dashboard',
    '/padre/perfil-hijo',
    '/padre/cursos',
    '/padre/comunicados',
    '/padre/mensajeria',
    '/padre/pagos',
  ],
};

describe('Menú lateral', () => {
  const logout = vi.fn();
  const role = signal<UserRole>('admin');
  const pending = signal<Record<string, number>>({});

  function render(width = 1440) {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    const fixture = TestBed.createComponent(NavbarComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    const click = (element: HTMLElement) => {
      element.click();
      fixture.detectChanges();
    };
    return { fixture, root, button, click, side: root.querySelector<HTMLElement>('#menu-lateral')! };
  }

  beforeEach(() => {
    logout.mockClear();
    role.set('admin');
    pending.set({});
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: signal({ name: 'Admin Prueba' }), userRole: role, authenticated: signal(true), logout },
        },
        {
          provide: NavBadgesService,
          useValue: { refresh: vi.fn(), badgeForPath: (path: string) => pending()[path] ?? 0, formatCount: String },
        },
      ],
    });
  });

  it.each(Object.entries(ROUTES) as [UserRole, string[]][])('muestra las opciones de %s, cada una con su icono', (who, routes) => {
    role.set(who);
    const rows = [...render().side.querySelectorAll<HTMLAnchorElement>('nav a')];

    expect(rows.map(row => row.getAttribute('href'))).toEqual(routes);
    expect(rows.every(row => !!row.querySelector('path')?.getAttribute('d'))).toBe(true);
  });

  it('avisa los pendientes junto a la opción y en el botón del celular', () => {
    role.set('profesor');
    pending.set({ '/profesor/actividad': 12, '/profesor/comunicados': 3 });

    const { side, root } = render(390);
    expect(side.querySelector('a[href="/profesor/actividad"] .count')?.textContent).toBe('12 pendientes');
    expect(side.querySelector('a[href="/profesor/cursos"] .count')).toBeNull();
    expect(root.querySelector('button[aria-label="Abrir menú, 15 pendientes"]')).not.toBeNull();
  });

  it('muestra quién tiene la sesión abierta y permite cerrarla', () => {
    const { side, click } = render();

    expect(side.querySelector('.account')?.textContent).toContain('Admin Prueba');
    expect(side.querySelector('.account')?.textContent).toContain('Administrador');
    click(side.querySelector<HTMLElement>('.account button.row')!);
    expect(logout).toHaveBeenCalledOnce();
  });

  it.each([
    ['admin', '/admin'],
    ['profesor', '/profesor'],
    ['padre', '/padre'],
    ['estudiante', ''],
  ] as [UserRole, string][])('abre perfil y configuración de %s desde el botón del usuario', (who, base) => {
    role.set(who);
    const { fixture, side, click } = render();
    const user = side.querySelector<HTMLButtonElement>('.account__who')!;
    const menu = side.querySelector<HTMLElement>('#menu-cuenta')!;
    expect(menu.hidden).toBe(true);

    click(user);
    expect(user.getAttribute('aria-expanded')).toBe('true');
    expect(menu.hidden).toBe(false);
    expect([...menu.querySelectorAll('a')].map(link => link.getAttribute('href'))).toEqual([
      `${base}/perfil`,
      `${base}/configuracion`,
    ]);

    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(menu.hidden).toBe(true);

    click(user);
    document.body.click();
    fixture.detectChanges();
    expect(menu.hidden).toBe(true);
  });

  it('se contrae y muestra el nombre de la opción señalada', () => {
    const { fixture, root, side, button, click } = render();
    click(button('Contraer el menú'));

    expect(side.classList).toContain('side--rail');
    expect(root.classList).toContain('sidebar-collapsed');
    side.querySelector('nav a[href="/admin/padres"]')!.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(root.querySelector('.tip')?.textContent).toBe('Padres');

    click(button('Mostrar el menú completo'));
    expect(side.classList).not.toContain('side--rail');
    expect(root.querySelector('.tip')).toBeNull();
  });

  it('en el celular se abre desde la barra y se cierra con Escape', () => {
    const { fixture, side, button, click } = render(390);
    expect(side.hasAttribute('inert')).toBe(true);

    click(button('Abrir menú'));
    expect(side.hasAttribute('inert')).toBe(false);
    expect(side.classList).toContain('side--open');

    side.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(side.hasAttribute('inert')).toBe(true);
  });

  it('se cierra solo si la ventana pasa a tamaño de computadora', () => {
    const { fixture, button, click } = render(390);
    click(button('Abrir menú'));
    expect(document.body.style.overflow).toBe('hidden');

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    expect(document.body.style.overflow).toBe('');
  });
});
