import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AuthService } from '../../../services/auth.service';
import { PadresAdminComponent } from '../padres-admin/padres-admin.component';
import { UsuariosComponent } from '../usuarios/usuarios.component';
import { ProfesoresComponent } from './profesores.component';

const filas = (html: HTMLElement) => [...html.querySelectorAll('.row')]
  .map(r => [...r.children].map(cell => cell.textContent!.replace(/\s+/g, ' ').trim()).join(' '));

function montar<T>(componente: new () => T, api: object) {
  TestBed.configureTestingModule({
    imports: [componente],
    providers: [
      provideRouter([]),
      { provide: AdminService, useValue: api },
      { provide: AuthService, useValue: { user: () => ({ id: 'u1' }) } },
    ],
  });
  const fixture = TestBed.createComponent(componente);
  fixture.detectChanges();
  const html = fixture.nativeElement as HTMLElement;
  const pulsar = (texto: string) => {
    [...html.querySelectorAll('button')].find(b => b.textContent!.includes(texto))!.click();
    fixture.detectChanges();
  };
  return { html, pulsar };
}

describe('Listas de profesores, padres y administradores', () => {
  afterEach(() => vi.restoreAllMocks());

  it('muestra qué dicta cada profesor y separa a quien no tiene cursos', () => {
    const dicta = (name: string, grade: string) => ({ course: { name }, section: { grade } });
    const { html, pulsar } = montar(ProfesoresComponent, {
      getAllTeachers: () => of({ data: [
        { id: 't1', status: 'activo', email: 'rosa@prueba.test', user: { id: 'u5', firstName: 'Rosa', lastName: 'Quispe' },
          assignments: [dicta('Comunicación', '5to Primaria'), dicta('Comunicación', '3ro Primaria'), dicta('Arte', '1ro Secundaria')] },
        { id: 't2', status: 'activo', user: { id: 'u6', firstName: 'Luis', lastName: 'Arias' }, assignments: [] },
      ] }),
    });
    expect(filas(html)[0]).toContain('Arias, Luis Sin cursos asignados');
    expect(filas(html)[1]).toContain('Arte 1ro Secundaria');
    expect(filas(html)[1]).toContain('Comunicación 3ro y 5to Primaria');
    pulsar('Sin cursos');
    expect(filas(html)).toHaveLength(1);
  });

  it('lleva de un padre a la ficha de cada hijo', () => {
    const { html } = montar(PadresAdminComponent, {
      getAllParents: () => of({ data: [
        { id: 'p1', relationship: 'Madre', phone: '999', status: 'ACTIVE', user: { firstName: 'Carmen', lastName: 'Flores' },
          children: [{ student: { id: 's1', grade: '3ro Primaria', user: { firstName: 'Mateo', lastName: 'Flores' } } }] },
        { id: 'p2', status: 'SUSPENDED', user: { firstName: 'Luis', lastName: 'García' }, children: [] },
      ] }),
    });
    expect(html.querySelector('a[href="/admin/estudiantes/s1"]')?.textContent).toBe('Mateo Flores');
    expect(filas(html)[1]).toContain('Cuenta suspendida');
    expect(filas(html)[1]).toContain('Sin hijos vinculados');
  });

  it('pregunta antes de restablecer la contraseña de un administrador', () => {
    const resetUserPassword = vi.fn(() => of({ message: '', tempPassword: 'Abcd-Efgh-2345' }));
    const preguntar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { html, pulsar } = montar(UsuariosComponent, {
      getAllUsers: () => of({ data: [{ id: 'u1', firstName: 'Ana', lastName: 'Paz', email: 'ana@prueba.test', displayStatus: 'activo' }] }),
      resetUserPassword,
    });
    expect(filas(html)[0]).toContain('Es tu cuenta');
    pulsar('Restablecer contraseña');
    expect(resetUserPassword).not.toHaveBeenCalled();
    preguntar.mockReturnValue(true);
    pulsar('Restablecer contraseña');
    expect(html.querySelector('[role=dialog]')?.textContent).toContain('Abcd-Efgh-2345');
  });
});
