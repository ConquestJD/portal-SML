import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AuthService } from '../../../services/auth.service';
import { RoleKind } from '../_shared/models/role.model';
import { CrearUsuarioComponent } from './crear-usuario.component';

const sesion = { provide: AuthService, useValue: { user: () => ({ id: 'cuenta-admin' }) } };

function montar(roleKind: RoleKind, respuesta: object) {
  const alta = () => of(respuesta);
  TestBed.configureTestingModule({
    imports: [CrearUsuarioComponent],
    providers: [
      provideRouter([]),
      sesion,
      { provide: AdminService, useValue: { createStudent: alta, createTeacher: alta, createParent: alta, createUser: alta } },
      {
        provide: ActivatedRoute,
        useValue: { data: of({ roleKind }), queryParams: of({}), params: of({}), snapshot: { data: { roleKind } } },
      },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(CrearUsuarioComponent);
  fixture.detectChanges();
  const c = fixture.componentInstance;
  c.formData.update((d) => ({
    ...d, dni: '70112233', firstName: 'Ana', lastName: 'Paz', email: 'ana@prueba.test',
    level: 'secundaria', grade: '1ro Secundaria',
  }));
  c.onSubmit();
  fixture.detectChanges();
  return { c, fixture, navigate, dialogo: () => fixture.nativeElement.querySelector('[role=dialog]') as HTMLElement | null };
}

describe('Alta de usuarios', () => {
  it('al guardar con datos sin llenar dice qué falta en cada campo', () => {
    const { c, fixture } = montar('teacher', {});
    const html = fixture.nativeElement as HTMLElement;
    c.closeAccess();
    c.formData.update((d) => ({ ...d, dni: '', email: 'ana', firstName: '' }));
    fixture.detectChanges();
    c.onSubmit();
    fixture.detectChanges();
    const errores = [...html.querySelectorAll('.sml-field__error')].map((e) => e.textContent!.trim());
    expect(errores).toEqual(['Escribe los nombres.', 'Escribe el DNI.', 'Debe ser como nombre@correo.com.']);
    expect(html.querySelector('.missing')!.textContent).toBe('Falta: Nombres y DNI.');
    expect(html.querySelector('[role=dialog]')).toBeNull();
  });

  it('empieza sin errores a la vista', () => {
    TestBed.configureTestingModule({
      imports: [CrearUsuarioComponent],
      providers: [
        provideRouter([]), sesion, { provide: AdminService, useValue: {} },
        { provide: ActivatedRoute, useValue: { data: of({ roleKind: 'student' }), queryParams: of({}), params: of({}), snapshot: { data: {} } } },
      ],
    });
    const fixture = TestBed.createComponent(CrearUsuarioComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sml-field__error')).toBeNull();
  });

  it('el nivel sale del grado elegido', () => {
    const { c, fixture } = montar('student', { studentCode: 's1', tempPassword: 'x' });
    const grado = fixture.nativeElement.querySelector('#field-grade') as HTMLSelectElement;
    grado.value = '4to Primaria';
    grado.dispatchEvent(new Event('change'));
    expect(c.formData()).toMatchObject({ grade: '4to Primaria', level: 'primaria' });
    expect([...grado.querySelectorAll('optgroup')].map(group => [group.label, group.querySelectorAll('option').length]))
      .toEqual([['Inicial', 3], ['Primaria', 6], ['Secundaria', 5]]);
  });

  it('muestra el código y la contraseña temporal del alumno, nunca su DNI', () => {
    const { dialogo } = montar('student', { studentCode: 's2026009', user: { username: 's2026009' }, tempPassword: 'Abcd-Efgh-2345' });
    expect(dialogo()?.textContent).toContain('s2026009');
    expect(dialogo()?.textContent).toContain('Abcd-Efgh-2345');
    expect(dialogo()?.textContent).not.toContain('70112233');
  });

  it.each<RoleKind>(['teacher', 'parent', 'admin'])('muestra el correo como usuario (%s)', (kind) => {
    const { dialogo } = montar(kind, { username: 'ana', tempPassword: 'Abcd-Efgh-2345' });
    expect(dialogo()?.textContent).toContain('ana@prueba.test');
    expect(dialogo()?.textContent).toContain('Abcd-Efgh-2345');
  });

  it('no sale de la pantalla hasta que el administrador confirma que guardó los datos', () => {
    const { dialogo, fixture, navigate } = montar('parent', { tempPassword: 'Abcd-Efgh-2345' });
    dialogo()!.parentElement!.click();
    fixture.detectChanges();
    expect(dialogo()).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();

    const guardado = [...dialogo()!.querySelectorAll('button')].find((b) => b.textContent!.includes('Ya los guardé'))!;
    guardado.click();
    fixture.detectChanges();
    expect(dialogo()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/admin/padres']);
  });

  it('con un backend anterior, sin contraseña temporal, muestra el DNI que sigue siendo válido', () => {
    const { dialogo } = montar('teacher', { username: 'ana' });
    expect(dialogo()?.textContent).toContain('70112233');
  });
});

const cuenta = { id: 'cuenta-1', firstName: 'Ana', lastName: 'Paz', username: 'ana', email: 'ana@prueba.test', phone: '999', status: 'ACTIVE' };

function editar(roleKind: RoleKind, api: Record<string, unknown>) {
  const servicio = {
    updateStudent: vi.fn(() => of({})),
    updateTeacher: vi.fn(() => of({})),
    updateParent: vi.fn(() => of({})),
    updateUser: vi.fn(() => of({})),
    patchUserStatus: vi.fn(() => of({})),
    resetUserPassword: vi.fn(() => of({ message: '', tempPassword: 'Abcd-Efgh-2345' })),
    ...api,
  };
  TestBed.configureTestingModule({
    imports: [CrearUsuarioComponent],
    providers: [
      provideRouter([]),
      sesion,
      { provide: AdminService, useValue: servicio },
      {
        provide: ActivatedRoute,
        useValue: { data: of({ roleKind }), queryParams: of({}), params: of({ id: 'ficha-1' }), snapshot: { data: { roleKind } } },
      },
    ],
  });
  vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(CrearUsuarioComponent);
  fixture.detectChanges();
  const html = fixture.nativeElement as HTMLElement;
  return { c: fixture.componentInstance, fixture, servicio, html, guardar: () => html.querySelector<HTMLButtonElement>('button[type=submit]')! };
}

describe('Edición de usuarios', () => {
  afterEach(() => vi.restoreAllMocks());

  const alumno = {
    id: 'ficha-1', studentCode: 's2026001', user: cuenta, dni: '70112233', grade: '1ro Primaria', level: 'Primaria',
    birthDate: '2015-04-03T00:00:00.000Z', gender: 'F', address: 'Av. Uno',
  };

  it('carga al alumno por su ficha y guarda los cambios, con el DNI incluido', () => {
    const { c, servicio } = editar('student', { getStudent: () => of(alumno) });
    expect(c.formData()).toMatchObject({ firstName: 'Ana', dni: '70112233', level: 'primaria', birthDate: '2015-04-03' });

    c.update('dni', '70112244');
    c.update('phone', '');
    c.onSubmit();
    expect(servicio.updateStudent).toHaveBeenCalledWith('ficha-1', expect.objectContaining({
      dni: '70112244', phone: '', grade: '1ro Primaria', level: 'Primaria', address: 'Av. Uno',
    }));
    expect(servicio.updateUser).not.toHaveBeenCalled();
  });

  it('no envía el grado de un alumno ya matriculado este año, porque la matrícula no cambiaría', () => {
    const { c, servicio, html } = editar('student', {
      getStudent: () => of({ ...alumno, enrollments: [{ id: 'm', status: 'ACTIVE', academicYear: { status: 'ACTIVE' } }] }),
    });
    expect(html.textContent).toContain('Ya está matriculado este año');
    c.onSubmit();
    expect(servicio.updateStudent.mock.calls[0]).not.toContainEqual(expect.objectContaining({ grade: expect.anything() }));
  });

  it('restablece la contraseña de la cuenta del alumno, no la de su ficha', () => {
    const { c, servicio } = editar('student', { getStudent: () => of(alumno) });
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    c.resetPassword();
    expect(servicio.resetUserPassword).not.toHaveBeenCalled();

    preguntar.mockReturnValue(true);
    c.resetPassword();
    expect(servicio.resetUserPassword).toHaveBeenCalledWith('cuenta-1');
  });

  it('suspende la cuenta del profesor al guardar y no ofrece escribir una contraseña', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { c, servicio, html } = editar('teacher', { getTeacher: () => of({ id: 'ficha-1', user: cuenta, status: 'activo' }) });
    expect(html.querySelector('input[type=password]')).toBeNull();
    expect(c.formData().status).toBe('ACTIVE');

    c.update('status', 'SUSPENDED');
    c.onSubmit();
    expect(servicio.updateTeacher).toHaveBeenCalled();
    expect(servicio.patchUserStatus).toHaveBeenCalledWith('cuenta-1', 'SUSPENDED');
  });

  it('avisa si los datos se guardaron pero el estado no', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { c } = editar('parent', {
      getParent: () => of({ id: 'ficha-1', user: cuenta }),
      patchUserStatus: () => throwError(() => ({ status: 500 })),
    });
    c.update('status', 'INACTIVE');
    c.onSubmit();
    expect(c.error()).toContain('Los datos se guardaron, pero no el estado');
    expect(c.success()).toBe('');
  });

  it('carga al administrador aunque se abra la dirección directamente', () => {
    const { c, servicio } = editar('admin', { getAllUsers: () => of({ data: [{ ...cuenta, id: 'ficha-1' }] }) });
    c.update('lastName', 'Ríos');
    c.onSubmit();
    expect(servicio.updateUser).toHaveBeenCalledWith('ficha-1', { firstName: 'Ana', lastName: 'Ríos', phone: '999' });
    expect(servicio.patchUserStatus).not.toHaveBeenCalled();
  });

  it('no deja guardar si la ficha no cargó', () => {
    const { guardar, c } = editar('teacher', { getTeacher: () => throwError(() => ({ status: 500 })) });
    expect(guardar().disabled).toBe(true);
    expect(c.error()).toContain('No se pudieron cargar los datos');
  });
});
