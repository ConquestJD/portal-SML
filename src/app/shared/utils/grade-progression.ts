/** Grados del colegio, del menor al mayor. */
export const GRADE_ORDER = [
  '3 años', '4 años', '5 años',
  '1ro Primaria', '2do Primaria', '3ro Primaria', '4to Primaria', '5to Primaria', '6to Primaria',
  '1ro Secundaria', '2do Secundaria', '3ro Secundaria', '4to Secundaria', '5to Secundaria',
] as const;

/** Los tres niveles del colegio, cada uno con sus grados. */
export const SCHOOL_GRADES = (['Inicial', 'Primaria', 'Secundaria'] as const)
  .map(level => ({ level, grades: GRADE_ORDER.filter(grade => gradeLevel(grade) === level) as readonly string[] }));

function position(grade: string | null | undefined): number {
  const wanted = (grade ?? '').trim().toLowerCase();
  return GRADE_ORDER.findIndex(g => g.toLowerCase() === wanted);
}

/** El grado siguiente. `null` si es el último o si el grado no es uno de los del colegio. */
export function nextGrade(grade: string | null | undefined): string | null {
  const i = position(grade);
  return i < 0 ? null : GRADE_ORDER[i + 1] ?? null;
}

export function isLastGrade(grade: string | null | undefined): boolean {
  return position(grade) === GRADE_ORDER.length - 1;
}

export function gradeLevel(grade: string): 'Inicial' | 'Primaria' | 'Secundaria' {
  if (/secundaria/i.test(grade)) return 'Secundaria';
  return /primaria/i.test(grade) ? 'Primaria' : 'Inicial';
}
