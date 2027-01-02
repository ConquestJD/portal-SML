import { EnvironmentInjector, createComponent, inputBinding } from '@angular/core';
import { Carnet, CarnetFaceComponent } from './carnet-face.component';
import { CARNET_CSS } from './carnet-face.styles';

/** Hoja A4 para recortar, o una tarjeta por página para una impresora de carnets. */
export type Paper = 'a4' | 'card';

export const CARNETS_PER_SHEET = 10;

const FRAME_ID = 'carnets-impresion';
const FONT = 'Hanken Grotesk';

const BASE_CSS = `
  @font-face { font-family: '${FONT}'; src: url('/fonts/hanken-grotesk-latin.woff2') format('woff2'); font-weight: 100 900; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page { break-after: page; }
  .page:last-child { break-after: auto; }
`;

const PAPER_CSS: Record<Paper, string> = {
  card: `
    @page { size: 85.6mm 54mm; margin: 0; }
    .page { height: 54mm; overflow: hidden; }
  `,
  // La cabecera pasa 0,8 mm de la línea de corte: un corte algo torcido no deja un filo blanco.
  a4: `
    @page { size: A4; margin: 0; }
    .page {
      display: grid;
      grid-template: repeat(5, 55.6mm) / repeat(2, 87.2mm);
      place-content: center;
      gap: 1.4mm 8mm;
      height: 296mm;
      overflow: hidden;
    }
    .cut {
      position: relative;
      box-sizing: border-box;
      padding: 0.8mm;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cut .carnet { overflow: visible; }
    .cut .carnet__band { inset: -0.8mm -0.8mm auto; height: 17.8mm; }
    .cut::before, .cut::after {
      --mark: linear-gradient(#0d1b2c, #0d1b2c) no-repeat;
      content: '';
      position: absolute;
      background: var(--mark), var(--mark), var(--mark), var(--mark);
      background-position: 0 0, 100% 0, 0 100%, 100% 100%;
    }
    .cut::before { inset: 0.8mm -3.4mm; background-size: 3mm 0.15mm; }
    .cut::after { inset: -1.2mm 0.8mm; background-size: 0.15mm 1mm; }
  `,
};

/** Imprime desde un marco oculto: una ventana emergente la puede bloquear el navegador sin avisar. */
export function printStudentCarnets(carnets: readonly Carnet[], paper: Paper, environmentInjector: EnvironmentInjector): void {
  const faces = carnets.filter(carnet => carnet.code).map(carnet => faceHtml(carnet, environmentInjector));
  if (!faces.length) return;
  document.getElementById(FRAME_ID)?.remove();

  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.title = 'Impresión de carnets';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  // `load` llega cuando ya cargaron el escudo y las fotos, o cuando alguna falló. Falta la letra, si aún no se había pedido.
  frame.addEventListener('load', () => {
    const view = frame.contentWindow;
    const print = () => {
      view?.addEventListener('afterprint', () => setTimeout(() => frame.remove()));
      view?.focus();
      view?.print();
    };
    const fonts = view?.document?.fonts;
    if (fonts) Promise.all([400, 500, 600, 700].map(weight => fonts.load(`${weight} 1rem '${FONT}'`))).then(print, print);
    else print();
  });
  frame.srcdoc = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Carnets ${carnets[0].year} Colegio Santa María Laura</title>
  <style>${BASE_CSS}${PAPER_CSS[paper]}${CARNET_CSS}</style>
</head>
<body>${pages(faces, paper)}</body>
</html>`;
  document.body.appendChild(frame);
}

function pages(faces: string[], paper: Paper): string {
  if (paper === 'card') return faces.map(face => `<div class="page">${face}</div>`).join('');
  const sheets: string[] = [];
  for (let i = 0; i < faces.length; i += CARNETS_PER_SHEET) {
    const cards = faces.slice(i, i + CARNETS_PER_SHEET).map(face => `<div class="cut">${face}</div>`).join('');
    sheets.push(`<div class="page">${cards}</div>`);
  }
  return sheets.join('');
}

/** El mismo componente de la pantalla. Angular escribe los datos como texto, así que un nombre nunca se lee como código. */
function faceHtml(carnet: Carnet, environmentInjector: EnvironmentInjector): string {
  const face = createComponent(CarnetFaceComponent, {
    environmentInjector,
    bindings: [inputBinding('carnet', () => carnet), inputBinding('lazy', () => false)],
  });
  face.changeDetectorRef.detectChanges();
  const html = (face.location.nativeElement as HTMLElement).innerHTML;
  face.destroy();
  return html;
}
