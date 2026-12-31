import { contrastWithWhite, duration, slotsOverlap, sortSlots, subjectColor, weekMinutes, whenTaught } from './schedule';

const slot = (day: string, startTime: string, endTime: string) => ({ day, startTime, endTime });

describe('Horario de un curso', () => {
  it('junta los días que comparten hora y los pone en el orden de la semana', () => {
    expect(whenTaught([slot('Jueves', '09:00', '11:00'), slot('Martes', '09:00', '11:00')])).toEqual(['Martes y jueves, 09:00 a 11:00']);
    expect(whenTaught([slot('Viernes', '08:00', '08:45'), slot('Lunes', '10:00', '11:30')]))
      .toEqual(['Lunes, 10:00 a 11:30', 'Viernes, 08:00 a 08:45']);
    expect(whenTaught([])).toEqual([]);
  });

  it('suma las horas de verdad, no las que el servidor pone por defecto', () => {
    expect(duration(weekMinutes([slot('Lunes', '08:00', '09:30'), slot('Martes', '08:00', '09:00')]))).toBe('2 h 30 min');
    expect(duration(120)).toBe('2 h');
    expect(duration(45)).toBe('45 min');
    expect(duration(0)).toBe('0 min');
  });

  it('dos clases seguidas no se cruzan; con un minuto en común, sí', () => {
    expect(slotsOverlap(slot('Lunes', '08:00', '09:00'), slot('Lunes', '09:00', '10:00'))).toBe(false);
    expect(slotsOverlap(slot('Miércoles', '08:00', '09:01'), slot('miercoles', '09:00', '10:00'))).toBe(true);
    expect(slotsOverlap(slot('Lunes', '08:00', '09:00'), slot('Martes', '08:00', '09:00'))).toBe(false);
  });

  it('un día que no conoce va al final', () => {
    expect(sortSlots([slot('Domingo', '08:00', '09:00'), slot('Sábado', '08:00', '09:00')]).map(s => s.day)).toEqual(['Sábado', 'Domingo']);
  });
});

describe('Color de una materia', () => {
  it('deja leer el texto blanco con cualquier color que se elija', () => {
    for (const color of ['#ffff00', '#3b82f6', '#ffffff', '#c41e3a', '#000000']) {
      expect(contrastWithWhite(subjectColor('Arte', color))).toBeGreaterThanOrEqual(5.5);
    }
  });

  it('sin color propio usa el del plan de estudios, también con nombres parecidos', () => {
    expect(subjectColor('Matemáticas')).toBe(subjectColor('Matemática', '#003366'));
    expect(subjectColor('Algo nuevo', 'rojo')).toBe(subjectColor('Otra cosa', null));
  });
});
