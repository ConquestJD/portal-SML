import { Observable } from 'rxjs';
import { AdminService, Created } from '../../../services/admin.service';
import { RoleKind, roleListPath, roleListLabel, roleSingularLabel } from '../_shared/models/role.model';

/** Datos del formulario, unificado para todos los roles. Qué campos se muestran lo decide `user-form.fields.ts`. */
export interface UserFormData {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  dni: string;
  address: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  // student
  level: string;
  grade: string;
  studentCode: string;
  birthDate: string;
  gender: string;
  // teacher
  teacherCode: string;
  bio: string;
  // parent
  relationship: string;
  occupation: string;
}

export function emptyFormData(): UserFormData {
  return {
    firstName: '', lastName: '', username: '', email: '', phone: '', dni: '', address: '', status: 'ACTIVE',
    level: '', grade: '', studentCode: '', birthDate: '', gender: '',
    teacherCode: '', bio: '',
    relationship: '', occupation: '',
  };
}

/** Normaliza el DNI a solo dígitos. */
export function usernameFromDni(dni: string): string {
  return (dni || '').replace(/\D/g, '');
}

/** El formulario maneja `primaria`; la API guarda `Primaria`. */
export function levelForApi(level: string): string | undefined {
  return level ? level.charAt(0).toUpperCase() + level.slice(1) : undefined;
}

export interface UserFormStrategy {
  kind: RoleKind;
  listPath: string;
  listLabel: string;
  singular: string;
  /** Construye el DTO para creación */
  buildCreateDto: (d: UserFormData) => Record<string, unknown>;
  /** Llama al endpoint de creación */
  create: (svc: AdminService, dto: Record<string, unknown>) => Observable<Created<object>>;
}

const role = (kind: RoleKind) => ({
  kind, listPath: roleListPath(kind), listLabel: roleListLabel(kind), singular: roleSingularLabel(kind),
});

/**
 * El usuario de un alumno es su código; el de los demás, su correo. La contraseña temporal
 * la genera siempre el servidor.
 */
export const USER_FORM_STRATEGIES: Record<RoleKind, UserFormStrategy> = {
  student: {
    ...role('student'),
    buildCreateDto: (d) => ({
      email: d.email || undefined,
      firstName: d.firstName,
      lastName: d.lastName,
      phone: d.phone || undefined,
      birthDate: d.birthDate || undefined,
      gender: d.gender || undefined,
      address: d.address || undefined,
      dni: usernameFromDni(d.dni) || d.dni,
      grade: d.grade || undefined,
      level: levelForApi(d.level),
    }),
    create: (svc, dto) => svc.createStudent(dto as never),
  },
  teacher: {
    ...role('teacher'),
    buildCreateDto: (d) => ({
      email: d.email.trim(),
      firstName: d.firstName,
      lastName: d.lastName,
      phone: d.phone || undefined,
      dni: usernameFromDni(d.dni) || d.dni,
      teacherCode: d.teacherCode || undefined,
      bio: d.bio || undefined,
    }),
    create: (svc, dto) => svc.createTeacher(dto as never),
  },
  parent: {
    ...role('parent'),
    buildCreateDto: (d) => ({
      email: d.email.trim(),
      firstName: d.firstName,
      lastName: d.lastName,
      phone: d.phone || undefined,
      dni: usernameFromDni(d.dni) || d.dni,
      relationship: d.relationship || undefined,
      occupation: d.occupation || undefined,
    }),
    create: (svc, dto) => svc.createParent(dto as never),
  },
  admin: {
    ...role('admin'),
    buildCreateDto: (d) => ({
      email: d.email.trim(),
      firstName: d.firstName,
      lastName: d.lastName,
      phone: d.phone || undefined,
      role: 'ADMIN',
      dni: usernameFromDni(d.dni) || d.dni,
    }),
    create: (svc, dto) => svc.createUser(dto as never),
  },
};
