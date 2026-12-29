import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { RoleKind } from '../_shared/models/role.model';
import { CrearUsuarioComponent } from './crear-usuario.component';

function montar(roleKind: RoleKind, respuesta: object) {
  const alta = () => of(respuesta);
  TestBed.configureTestingModule({
    imports: [CrearUsuarioComponent],
    providers: [
      provideRouter([]),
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
