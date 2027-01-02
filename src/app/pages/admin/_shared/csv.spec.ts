import { csvText } from './csv';

describe('Descarga para Excel', () => {
  const line = (...cells: (string | number)[]) => csvText(['Columna'], [cells]).split('\r\n')[1];

  it('separa en columnas y conserva las tildes', () => {
    expect(csvText(['Grado', 'Alumno'], [['1ro Primaria', 'Ana Ñahui']])).toBe('\uFEFFGrado;Alumno\r\n1ro Primaria;Ana Ñahui');
  });

  it('no parte una celda que lleva comillas o punto y coma', () => {
    expect(line('Arte; Música', 'Curso "B"', 250)).toBe('"Arte; Música";"Curso ""B""";250');
  });

  it('no deja que un nombre se ejecute como fórmula', () => {
    expect(line('=HYPERLINK(1)', '@SUM(1)')).toBe(' =HYPERLINK(1); @SUM(1)');
  });

  it('conserva el cero inicial de un DNI', () => {
    expect(line('01234567', '71234567')).toBe('"=""01234567""";71234567');
  });
});
