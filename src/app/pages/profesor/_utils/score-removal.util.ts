/** Vaciar una nota guardada la borra. Se pregunta antes, porque el alumno y sus padres dejan de verla. */
export function confirmScoreRemoval(names: string[]): boolean {
  if (!names.length) return true;
  const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} y ${names.length - 3} más` : names.join(', ');
  return names.length === 1
    ? confirm(`¿Borrar la nota de ${list}? El alumno y sus padres dejarán de verla.`)
    : confirm(`¿Borrar ${names.length} notas? Son las de ${list}. Los alumnos y sus padres dejarán de verlas.`);
}
