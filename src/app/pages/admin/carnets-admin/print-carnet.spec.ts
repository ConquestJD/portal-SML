import { printStudentCarnets } from './print-carnet';

const alumno = (code: string) => ({ fullName: 'Ana <b>Paz</b>', code, grade: '1ro Primaria', level: 'Primaria' });
const marco = () => document.querySelector<HTMLIFrameElement>('iframe#carnets-impresion');

describe('Impresión de carnets', () => {
  afterEach(() => marco()?.remove());

  it('prepara los carnets sin abrir ventanas que el navegador pueda bloquear', () => {
    const abrir = vi.spyOn(window, 'open');
    printStudentCarnets([alumno('s2026001'), alumno('s2026002')]);
    expect(abrir).not.toHaveBeenCalled();
    expect(marco()!.srcdoc.match(/<article/g)).toHaveLength(2);
    expect(marco()!.srcdoc).toContain('Ana &lt;b&gt;Paz&lt;/b&gt;');
  });

  it('manda a imprimir una vez, cuando ya cargó', () => {
    printStudentCarnets([alumno('s2026001')]);
    const imprimir = vi.fn();
    Object.defineProperty(marco()!, 'contentWindow', { value: { print: imprimir, focus: vi.fn(), addEventListener: vi.fn() } });
    marco()!.dispatchEvent(new Event('load'));
    expect(imprimir).toHaveBeenCalledTimes(1);
  });
});
