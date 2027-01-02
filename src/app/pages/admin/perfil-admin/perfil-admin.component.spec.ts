import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { PerfilAdminComponent } from './perfil-admin.component';

function open(changePassword = vi.fn(() => of({}))) {
  const user = signal({ id: 'a1', username: 'ana.soto', email: 'ana@sml.test', name: 'Ana Soto', firstName: 'Ana', lastName: 'Soto', role: 'admin' });
  TestBed.configureTestingModule({
    imports: [PerfilAdminComponent],
    providers: [provideRouter([]), { provide: AuthService, useValue: { user, getMe: () => of({}), changePassword } }],
  });
  const fixture = TestBed.createComponent(PerfilAdminComponent);
  fixture.detectChanges();
  return { fixture, changePassword };
}

async function send(fixture: ComponentFixture<unknown>, current: string, next: string, again: string) {
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  for (const [name, value] of Object.entries({ current, next, again })) {
    const input = page.querySelector<HTMLInputElement>(`#password-${name}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  page.querySelector('form')!.dispatchEvent(new Event('submit'));
  fixture.detectChanges();
  return [...page.querySelectorAll('.sml-field__error')].map(error => error.textContent);
}

describe('Perfil del administrador: contraseña', () => {
  it('dice en cada campo qué falta y no llama al servidor', async () => {
    const { fixture, changePassword } = open();
    expect(await send(fixture, '', 'corta', '')).toEqual(['Escribe tu contraseña actual', 'Usa 8 caracteres o más', 'Repite la contraseña nueva']);
    expect(await send(fixture, 'la de antes', '12345678', 'otra cosa')).toEqual(['', 'Añade alguna letra', 'No coincide con la nueva']);
    expect(await send(fixture, 'la de antes', 'la de antes', 'la de antes')).toEqual(['', 'Debe ser distinta de la actual', '']);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('la cambia, limpia los campos y lo confirma', async () => {
    const { fixture, changePassword } = open();
    expect(await send(fixture, 'la de antes', 'laguna azul', 'laguna azul')).toEqual(['', '', '']);
    expect(changePassword).toHaveBeenCalledWith('la de antes', 'laguna azul');
    expect(fixture.nativeElement.textContent).toContain('Contraseña cambiada.');
  });

  it('si la actual no es correcta, lo dice en su campo y en español', async () => {
    const { fixture } = open(vi.fn(() => throwError(() => ({ status: 400, error: { error: { message: 'Current password is incorrect' } } }))));
    expect(await send(fixture, 'otra', 'laguna azul', 'laguna azul')).toEqual(['No es tu contraseña actual', '', '']);
  });
});
