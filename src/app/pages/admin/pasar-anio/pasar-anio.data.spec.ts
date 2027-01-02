import { PromotionRow, outcomeOf, planByGrade, suggestedDestination } from './pasar-anio.data';

const row = (grade: string, destination: string) => ({ enrollmentId: `${grade}-${destination}`, grade, destination }) as PromotionRow;

describe('Plan de cambio de año', () => {
  it('propone el grado siguiente, egresar al terminar y nada si el grado no existe', () => {
    expect(['5 años', '6to Primaria', '5to Secundaria', '3ro', ''].map(suggestedDestination)).toEqual(['1ro Primaria', '1ro Secundaria', 'EGRESA', '', '']);
  });

  it('cada alumno cae en un solo grupo', () => {
    expect(outcomeOf(row('3ro Primaria', '4to Primaria'))).toBe('suben');
    expect(outcomeOf(row('3ro Primaria', '3ro Primaria'))).toBe('repiten');
    expect(outcomeOf(row('3ro Primaria', '2do Primaria'))).toBe('repiten');
    expect(outcomeOf(row('3ro', '1ro Primaria'))).toBe('suben');
    expect(outcomeOf(row('3ro Primaria', 'SE_RETIRA'))).toBe('salen');
    expect(outcomeOf(row('3ro Primaria', ''))).toBe('decidir');
  });

  it('resume cada grado, lo habitual primero y lo que falta decidir al final', () => {
    const [group] = planByGrade(['', 'SE_RETIRA', '3ro Primaria', '4to Primaria', '4to Primaria'].map(to => row('3ro Primaria', to)));
    expect(group.parts.map(part => part.text)).toEqual(['2 pasan a 4to Primaria', '1 repite', '1 se retira', '1 por decidir']);
    expect(group.parts.filter(part => part.alert)).toHaveLength(1);
    expect(group.usual.map(option => option.value)).toEqual(['4to Primaria', '3ro Primaria']);
    expect(group.others).not.toContain('4to Primaria');
  });

  it('de Inicial se pasa a Primaria', () => {
    const [four, five] = planByGrade([row('4 años', '5 años'), row('5 años', '1ro Primaria')]);
    expect([four, five].map(({ parts }) => parts[0].text)).toEqual(['1 pasa a Inicial 5 años', '1 pasa a 1ro Primaria']);
    expect(four.usual.map(({ label }) => label)).toEqual(['Pasa a Inicial 5 años', 'Repite Inicial 4 años']);
  });

  it('un grado que no existe deja elegir cualquiera', () => {
    const [group] = planByGrade([row('3ro', '')]);
    expect(group.usual).toEqual([]);
    expect(group.others).toHaveLength(14);
  });
});
