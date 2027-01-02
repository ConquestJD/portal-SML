/** Estilos del carnet para la pantalla y para el papel. `--mm` es un milímetro del carnet. */
export const CARNET_CSS = `
  .carnet {
    position: relative;
    box-sizing: border-box;
    width: calc(85.6 * var(--mm, 1mm));
    height: calc(54 * var(--mm, 1mm));
    overflow: hidden;
    background: #fff;
    color: #0d1b2c;
    font-family: 'Hanken Grotesk', 'Segoe UI', system-ui, sans-serif;
    font-weight: 400;
    text-align: left;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .carnet p { margin: 0; padding: 0; }

  /* Cabecera: la laguna sobre azul noche, cerrada con la cinta del escudo */
  .carnet__band {
    position: absolute;
    inset: 0 0 auto;
    box-sizing: border-box;
    height: calc(17 * var(--mm, 1mm));
    border-bottom: calc(1.8 * var(--mm, 1mm)) solid #0c4474;
    background: #00182f;
  }
  .carnet__band::after {
    content: '';
    position: absolute;
    inset: auto 0 calc(-1.8 * var(--mm, 1mm));
    box-sizing: border-box;
    height: calc(1.8 * var(--mm, 1mm));
    border-block: calc(0.4 * var(--mm, 1mm)) solid #c00000;
  }
  .carnet__band img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
    object-position: 50% 30%;
    opacity: 0.36;
  }
  .carnet__crest {
    position: absolute;
    top: calc(2.1 * var(--mm, 1mm));
    left: calc(31.4 * var(--mm, 1mm));
    width: calc(9 * var(--mm, 1mm));
    height: auto;
  }
  .carnet .carnet__school {
    position: absolute;
    top: calc(3.3 * var(--mm, 1mm));
    left: calc(42.8 * var(--mm, 1mm));
    color: #fff;
    font-size: calc(4.6 * var(--mm, 1mm));
    font-weight: 600;
    letter-spacing: -0.02em;
    line-height: 1.1;
    white-space: nowrap;
  }
  .carnet__school span {
    display: block;
    color: #fff;
    font-size: calc(2.7 * var(--mm, 1mm));
    font-weight: 400;
    letter-spacing: 0;
  }

  .carnet__photo {
    position: absolute;
    top: calc(4.6 * var(--mm, 1mm));
    left: calc(4.6 * var(--mm, 1mm));
    box-sizing: border-box;
    width: calc(23.2 * var(--mm, 1mm));
    height: calc(29 * var(--mm, 1mm));
    overflow: hidden;
    border: calc(0.8 * var(--mm, 1mm)) solid #fff;
    border-radius: calc(1.6 * var(--mm, 1mm));
    background: #e3eaf2;
  }
  .carnet__photo > * {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: #b6c6d8;
    object-fit: cover;
    object-position: 50% 20%;
  }
  .carnet .carnet__year {
    position: absolute;
    bottom: calc(3.3 * var(--mm, 1mm));
    left: calc(5.4 * var(--mm, 1mm));
    color: #003366;
    font-size: calc(6.7 * var(--mm, 1mm));
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 0.9;
  }
  .carnet__year span {
    display: block;
    margin-bottom: calc(0.8 * var(--mm, 1mm));
    color: #44556a;
    font-size: calc(2.9 * var(--mm, 1mm));
    font-weight: 500;
    letter-spacing: 0;
    line-height: 1;
  }

  .carnet__who {
    position: absolute;
    top: calc(19.6 * var(--mm, 1mm));
    right: calc(3.4 * var(--mm, 1mm));
    left: calc(31.4 * var(--mm, 1mm));
  }
  .carnet .carnet__name {
    font-size: calc(4.2 * var(--mm, 1mm));
    line-height: 1.18;
  }
  .carnet__name b {
    display: block;
    color: #003366;
    font-size: calc(5.1 * var(--mm, 1mm));
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.08;
  }
  .carnet .carnet__grade {
    margin-top: calc(0.9 * var(--mm, 1mm));
    color: #44556a;
    font-size: calc(3.2 * var(--mm, 1mm));
    line-height: 1.2;
  }
  .carnet__who--long { top: calc(18.7 * var(--mm, 1mm)); }
  .carnet .carnet__who--long .carnet__name { font-size: calc(3.3 * var(--mm, 1mm)); line-height: 1.15; }
  .carnet__who--long b { font-size: calc(3.8 * var(--mm, 1mm)); }
  .carnet .carnet__who--long .carnet__grade { margin-top: calc(0.5 * var(--mm, 1mm)); font-size: calc(3 * var(--mm, 1mm)); }

  /* Cada barra fina mide 1/75 de pulgada: 4 puntos justos en una impresora de 300, 8 en una de 600.
     A los lados quedan más de 3,4 mm blancos, que el lector necesita para saber dónde empieza el código. */
  .carnet__code {
    position: absolute;
    bottom: calc(3.2 * var(--mm, 1mm));
    left: calc(31.4 * var(--mm, 1mm));
  }
  .carnet__code svg {
    display: block;
    width: calc(var(--modules) * 0.33867 * var(--mm, 1mm));
    max-width: calc(50.6 * var(--mm, 1mm));
    height: calc(9 * var(--mm, 1mm));
    fill: #000;
  }
  .carnet .carnet__code p {
    margin-top: calc(1 * var(--mm, 1mm));
    font-size: calc(3 * var(--mm, 1mm));
    font-weight: 600;
    letter-spacing: 0.04em;
    line-height: 0.9;
  }
`;
