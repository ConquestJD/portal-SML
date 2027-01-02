import { describe, expect, it } from 'vitest';
import { gradeWithLevel } from './grade-label';

describe('gradeWithLevel', () => {
  it('no repite el nivel que el grado ya dice', () => {
    expect(gradeWithLevel('3ro Secundaria', 'Secundaria')).toBe('3ro Secundaria');
  });

  it('pone el nivel delante en Inicial, para que "3 años" no parezca una edad', () => {
    expect(gradeWithLevel('3 años', 'Inicial')).toBe('Inicial 3 años');
  });

  it('completa un grado sin nivel y se queda con lo que haya', () => {
    expect(gradeWithLevel('3ro', 'Primaria')).toBe('3ro Primaria');
    expect(gradeWithLevel(' 3ro Primaria ', null)).toBe('3ro Primaria');
    expect(gradeWithLevel(undefined, '')).toBe('');
  });
});
