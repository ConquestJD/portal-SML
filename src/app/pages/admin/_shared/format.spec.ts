import { ageOn, byLastName, initials, listGrades, longDate, matchesWords, momentDate, personName, serverMessage } from './format';

describe('Textos de la sección Personas', () => {
  it('busca sin tildes, en cualquier orden y en varios datos a la vez', () => {
    expect(matchesWords('nahui maria', 'María José Ñahui', 's2026001')).toBe(true);
    expect(matchesWords('maria 2026001', 'María José Ñahui', 's2026001')).toBe(true);
    expect(matchesWords('maria flores', 'María José Ñahui', undefined)).toBe(false);
    expect(matchesWords('  ', null)).toBe(true);
  });

  it('separa nombre y apellido, y ordena por apellido', () => {
    expect(personName({ user: { firstName: ' Ana ', lastName: 'Paz' }, name: 'otro' })).toEqual({ firstName: 'Ana', lastName: 'Paz' });
    expect(personName({ name: 'Ana Paz' })).toEqual({ firstName: '', lastName: 'Ana Paz' });
    expect(initials({ firstName: 'ana', lastName: 'paz' })).toBe('AP');
    expect([{ firstName: 'B', lastName: 'Ñahui' }, { firstName: 'A', lastName: 'Ñahui' }, { firstName: 'Z', lastName: 'Nieto' }].sort(byLastName))
      .toEqual([{ firstName: 'Z', lastName: 'Nieto' }, { firstName: 'A', lastName: 'Ñahui' }, { firstName: 'B', lastName: 'Ñahui' }]);
  });

  it('junta los grados por nivel', () => {
    expect(listGrades(['1ro Secundaria', '5to Primaria', '3ro Primaria', '3ro Primaria', ''])).toBe('3ro y 5to Primaria, 1ro Secundaria');
    expect(listGrades([])).toBe('');
  });

  it('no mueve de día una fecha sola y pone un momento en el día de Lima', () => {
    expect(longDate('2015-04-03T00:00:00.000Z')).toBe('3 de abril de 2015');
    expect(momentDate('2026-08-11T02:00:00.000Z')).toBe('10 de agosto de 2026');
    expect(longDate('2026-09-05T17:00:00.000Z')).toBe('5 de septiembre de 2026');
    expect(longDate(undefined)).toBe('');
  });

  it('cuenta los años cumplidos', () => {
    expect(ageOn('2015-04-03', '2026-04-02')).toBe(10);
    expect(ageOn('2015-04-03T00:00:00.000Z', '2026-04-03')).toBe(11);
  });

  it('usa el mensaje del servidor solo si trae uno', () => {
    expect(serverMessage({ error: { error: { message: ['a', 'b'] } } })).toBe('a. b');
    expect(serverMessage(new Error('x'))).toBe('');
  });
});
