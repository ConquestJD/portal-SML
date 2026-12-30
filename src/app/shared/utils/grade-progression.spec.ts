import { gradeLevel, isLastGrade, nextGrade } from './grade-progression';

describe('Grado siguiente', () => {
  it('sube un grado y cambia de nivel al terminar cada uno', () => {
    expect(nextGrade('3ro Primaria')).toBe('4to Primaria');
    expect(nextGrade('5 años')).toBe('1ro Primaria');
    expect(nextGrade(' 6TO primaria ')).toBe('1ro Secundaria');
    expect(gradeLevel('1ro Secundaria')).toBe('Secundaria');
    expect(gradeLevel('4 años')).toBe('Inicial');
  });

  it('no inventa un grado para el último ni para uno desconocido', () => {
    expect(nextGrade('5to Secundaria')).toBeNull();
    expect(isLastGrade('5to Secundaria')).toBe(true);
    expect(nextGrade('3ro')).toBeNull();
    expect(isLastGrade('')).toBe(false);
  });
});
