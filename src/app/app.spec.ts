import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  it('se crea con el contenedor de rutas', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
