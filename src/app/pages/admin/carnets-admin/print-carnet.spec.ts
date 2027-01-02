import { EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Carnet } from './carnet-face.component';
import { Paper, printStudentCarnets } from './print-carnet';

const alumno = (code: string): Carnet => ({
  firstName: 'Ana', lastName: '<b>Paz</b>', grade: '1ro Primaria', code, year: '2026', photo: 'https://fotos.test/ana.jpg',
});
const marco = () => document.querySelector<HTMLIFrameElement>('iframe#carnets-impresion');
const imprimir = (carnets: Carnet[], papel: Paper = 'a4') => printStudentCarnets(carnets, papel, TestBed.inject(EnvironmentInjector));
const hojas = () => [...new DOMParser().parseFromString(marco()!.srcdoc, 'text/html').querySelectorAll('.page')];

describe('Impresión de carnets', () => {
  afterEach(() => marco()?.remove());

  it('prepara los carnets sin abrir ventanas que el navegador pueda bloquear', () => {
    const abrir = vi.spyOn(window, 'open');
    imprimir([alumno('s2026001'), alumno('s2026002')]);
    expect(abrir).not.toHaveBeenCalled();
    expect(marco()!.srcdoc.match(/<article/g)).toHaveLength(2);
    expect(marco()!.srcdoc).toContain('&lt;b&gt;Paz&lt;/b&gt;');
  });

  it('manda a imprimir una vez, cuando ya cargó', () => {
    imprimir([alumno('s2026001')]);
    const print = vi.fn();
    Object.defineProperty(marco()!, 'contentWindow', { value: { print, focus: vi.fn(), addEventListener: vi.fn() } });
    marco()!.dispatchEvent(new Event('load'));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('reparte diez carnets por hoja A4, o uno por página en una impresora de carnets', () => {
    const lista = Array.from({ length: 23 }, (_, i) => alumno(`s2026${i + 100}`));
    imprimir(lista);
    expect(hojas().map(hoja => hoja.querySelectorAll('article').length)).toEqual([10, 10, 3]);
    expect(marco()!.srcdoc).toContain('size: A4');

    imprimir(lista, 'card');
    expect(hojas()).toHaveLength(23);
    expect(marco()!.srcdoc).toContain('size: 85.6mm 54mm');
  });

  it('pide todas las fotos antes de imprimir y no imprime a quien no tiene código', () => {
    imprimir([alumno('s2026001'), alumno('')]);
    expect(hojas()[0].querySelectorAll('article')).toHaveLength(1);
    expect(hojas()[0].querySelector('.carnet__photo img')?.hasAttribute('loading')).toBe(false);
  });
});
