import { GRADE_ORDER, isLastGrade, nextGrade } from '../../../shared/utils/grade-progression';
import { compareGrades, gradeName } from '../_shared';

/** Destinos que no son un grado. Vacío: el alumno se queda como está y sigue en la lista. */
export const PENDING = '';
export const GRADUATES = 'EGRESA';
export const LEAVES = 'SE_RETIRA';

export interface PromotionRow {
  enrollmentId: string;
  studentId: string;
  name: string;
  lastName: string;
  firstName: string;
  code: string;
  grade: string;
  section: string;
  /** Con la cuenta suspendida no se matricula: el servidor dejaría la ficha activa y el acceso cerrado. */
  suspended: boolean;
  /** Ya tiene matrícula en el año nuevo; solo falta cerrar la anterior. */
  enrolledIn: string;
  destination: string;
}

export const isGrade = (destination: string) => destination !== PENDING && destination !== GRADUATES && destination !== LEAVES;

/** Lo que le toca a un alumno si nadie dice otra cosa. */
export const suggestedDestination = (grade: string): string => nextGrade(grade) ?? (isLastGrade(grade) ? GRADUATES : PENDING);

const known = (grade: string) => GRADE_ORDER.some(one => one.toLowerCase() === grade.trim().toLowerCase());
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type Outcome = 'suben' | 'repiten' | 'salen' | 'decidir';

export function outcomeOf({ grade, destination }: Pick<PromotionRow, 'grade' | 'destination'>): Outcome {
  if (destination === PENDING) return 'decidir';
  if (!isGrade(destination)) return 'salen';
  return known(grade) && compareGrades(destination, grade) <= 0 ? 'repiten' : 'suben';
}

export interface GradePlan {
  grade: string;
  rows: PromotionRow[];
  /** "11 pasan a 2do Primaria", "1 repite" */
  parts: { text: string; alert: boolean }[];
  /** Los destinos habituales van primero; los demás grados, aparte. */
  usual: { value: string; label: string }[];
  others: string[];
}

function partText(grade: string, destination: string, count: number): string {
  const one = count === 1;
  if (destination === PENDING) return `${count} por decidir`;
  if (destination === GRADUATES) return one ? '1 egresa' : `${count} egresan`;
  if (destination === LEAVES) return one ? '1 se retira' : `${count} se retiran`;
  if (same(destination, grade)) return one ? '1 repite' : `${count} repiten`;
  return `${count} ${one ? 'pasa' : 'pasan'} a ${gradeName(destination)}`;
}

/** Los alumnos por grado, del menor al mayor, con lo que le pasará a cada grupo. */
export function planByGrade(rows: readonly PromotionRow[]): GradePlan[] {
  const groups = new Map<string, PromotionRow[]>();
  for (const row of rows) groups.set(row.grade, [...(groups.get(row.grade) ?? []), row]);
  return [...groups].map(([grade, list]) => {
    const counts = new Map<string, number>();
    for (const { destination } of list) counts.set(destination, (counts.get(destination) ?? 0) + 1);
    const up = suggestedDestination(grade);
    // Primero lo que le toca al grado, al final lo que falta decidir
    const rank = (destination: string) => destination === PENDING ? 3 : destination === up ? 0 : isGrade(destination) ? 1 : 2;
    const usual = [
      ...(isGrade(up) ? [{ value: up, label: `Pasa a ${gradeName(up)}` }] : []),
      ...(known(grade) ? [{ value: GRADE_ORDER.find(one => same(one, grade))!, label: `Repite ${gradeName(grade)}` }] : []),
    ];
    return {
      grade, rows: list,
      parts: [...counts].sort(([a], [b]) => rank(a) - rank(b) || compareGrades(a, b))
        .map(([destination, count]) => ({ text: partText(grade, destination, count), alert: destination === PENDING })),
      usual,
      others: GRADE_ORDER.filter(one => !usual.some(({ value }) => value === one)),
    };
  });
}
