import { GRADE_ORDER, gradeLevel } from '../../../shared/utils/grade-progression';
import type { RoleKind } from '../_shared/models/role.model';
import type { UserFormData } from './user-form.strategies';

export type FieldKey = keyof UserFormData;

export interface Option {
  value: string;
  label: string;
}

export interface Field {
  key: FieldKey;
  label: string;
  type?: 'text' | 'tel' | 'email' | 'date' | 'select' | 'textarea';
  optional?: boolean;
  /** Ocupa las dos columnas. */
  wide?: boolean;
  /** El dato se ve, pero no se cambia desde aquí; `hint` dice por qué. */
  locked?: boolean;
  hint?: string;
  numeric?: boolean;
  empty?: string;
  options?: Option[];
  groups?: { label: string; options: Option[] }[];
}

export interface Area {
  title: string;
  lead?: string;
  fields: Field[];
}

export interface FormContext {
  edit: boolean;
  /** Ya tiene matrícula este año. */
  gradeLocked: boolean;
  /** Es la cuenta de quien está usando el portal. */
  own: boolean;
  /** Grado guardado: se ofrece aunque no esté entre los de la lista. */
  grade: string;
  /** Usuario con el que entra, si ya tiene. */
  username: string;
}

const asOptions = (values: readonly string[]): Option[] => values.map(value => ({ value, label: value }));

const RELATIONSHIPS = ['Padre', 'Madre', 'Tutor', 'Abuelo', 'Abuela', 'Tío', 'Tía', 'Apoderado'];

const NAMES: Field[] = [
  { key: 'firstName', label: 'Nombres' },
  { key: 'lastName', label: 'Apellidos' },
];
const DNI: Field = { key: 'dni', label: 'DNI', numeric: true };
const PHONE: Field = { key: 'phone', label: 'Teléfono', type: 'tel', optional: true };

const TITLES: Record<RoleKind, string> = {
  student: 'Datos del estudiante', teacher: 'Datos del profesor', parent: 'Datos del apoderado', admin: 'Datos del administrador',
};

/** Qué se pide para cada persona, en el orden en que se llena. */
export function formAreas(kind: RoleKind, context: FormContext): Area[] {
  if (kind === 'student') return studentAreas(context);

  const { edit } = context;
  // El servidor no guarda el DNI de profesores, padres ni administradores: solo lo pide al registrarlos.
  const person: Field[] = [...NAMES, ...(edit ? [] : [DNI]), PHONE];
  if (kind === 'teacher') {
    if (!edit) person.push({ key: 'teacherCode', label: 'Código del profesor', optional: true, hint: 'Si lo dejas vacío, se crea solo.' });
    person.push({ key: 'bio', label: 'Presentación', type: 'textarea', optional: true, wide: true });
  }
  if (kind === 'parent') {
    person.push(
      { key: 'relationship', label: 'Parentesco', type: 'select', optional: true, empty: 'Sin especificar', options: asOptions(RELATIONSHIPS) },
      { key: 'occupation', label: 'Ocupación', optional: true },
    );
  }
  return [
    { title: TITLES[kind], lead: kind === 'parent' && !edit ? 'Después de registrarlo, vincula a sus hijos desde su ficha.' : undefined, fields: person },
    accessArea(kind, context),
  ];
}

function accessArea(kind: RoleKind, { edit, own }: FormContext): Area {
  const fixed = edit && kind === 'admin';
  const fields: Field[] = [{
    key: 'email', label: 'Correo', type: 'email', locked: fixed, wide: !edit,
    hint: fixed ? 'Es su usuario y solo se define al registrarlo.' : 'Es su usuario: con este correo entra al portal.',
  }];
  if (edit) {
    fields.push({
      key: 'status', label: 'Cuenta', type: 'select', locked: own,
      hint: own ? 'No puedes bloquear tu propia cuenta.' : 'Suspendida o inactiva, no puede entrar.',
      options: [
        { value: 'ACTIVE', label: 'Activa' },
        { value: 'SUSPENDED', label: 'Suspendida' },
        { value: 'INACTIVE', label: 'Inactiva' },
      ],
    });
  }
  return { title: 'Acceso al portal', lead: edit ? undefined : 'Al registrarlo verás su contraseña temporal para entregársela.', fields };
}

function studentAreas({ edit, gradeLocked, grade, username }: FormContext): Area[] {
  const known = GRADE_ORDER.filter(name => gradeLevel(name) !== 'Inicial') as readonly string[];
  const groups = ['Primaria', 'Secundaria'].map(label => ({ label, options: asOptions(known.filter(name => gradeLevel(name) === label)) }));
  if (grade && !known.includes(grade)) groups.unshift({ label: 'Grado guardado', options: asOptions([grade]) });
  return [
    {
      title: TITLES.student,
      fields: [
        ...NAMES, DNI,
        { key: 'birthDate', label: 'Fecha de nacimiento', type: 'date', optional: true },
        {
          key: 'gender', label: 'Sexo', type: 'select', optional: true, empty: 'Sin especificar',
          options: [{ value: 'F', label: 'Femenino' }, { value: 'M', label: 'Masculino' }],
        },
      ],
    },
    {
      title: 'Matrícula',
      lead: edit ? undefined : 'Queda matriculado en el año vigente y se crean sus pensiones.',
      fields: [{
        key: 'grade', label: 'Grado', type: 'select', empty: 'Elige un grado', groups, locked: gradeLocked,
        hint: gradeLocked ? 'Ya está matriculado este año: el grado sale de su matrícula y no se cambia desde aquí.' : undefined,
      }],
    },
    {
      title: 'Contacto',
      fields: [
        PHONE,
        {
          key: 'email', label: 'Correo', type: 'email', optional: !edit, locked: edit,
          hint: edit ? 'Solo se define al registrarlo.' : undefined,
        },
        { key: 'address', label: 'Dirección', optional: true, wide: true },
      ],
    },
    {
      title: 'Acceso al portal',
      lead: edit ? `Entra con su código, ${username}.` : 'Al registrarlo verás su código, que es su usuario, y su contraseña temporal para entregárselos.',
      fields: [],
    },
  ];
}
