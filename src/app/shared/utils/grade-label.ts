/** El grado con su nivel dicho una sola vez: "3ro Secundaria", "Inicial 3 años". */
export function gradeWithLevel(grade?: string | null, level?: string | null): string {
  const name = (grade ?? '').trim();
  const stage = (level ?? '').trim();
  if (!name || !stage || name.toLowerCase().includes(stage.toLowerCase())) return name || stage;
  return /^\d+ años$/i.test(name) ? `${stage} ${name}` : `${name} ${stage}`;
}
