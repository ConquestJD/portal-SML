import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { Observable, map, of, switchMap } from 'rxjs';
import { AdminService, Created, StudentItem } from '../../../services/admin.service';
import { AuthService } from '../../../services/auth.service';
import {
  USER_FORM_STRATEGIES, UserFormStrategy, UserFormData, emptyFormData, FieldKey, usernameFromDni,
  studentAccessCodeExample, levelForApi,
} from './user-form.strategies';
import { RoleKind } from '../_shared/models/role.model';
import { AdminBreadcrumbComponent } from '../_shared/components/breadcrumb/admin-breadcrumb.component';
import { AccessInfo, AdminAccessDialogComponent } from '../_shared/components/access-dialog/admin-access-dialog.component';
import { HERO } from '../../../shared/utils/hero-image';

@Component({
  selector: 'app-crear-usuario',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AdminBreadcrumbComponent, AdminAccessDialogComponent],
  templateUrl: './crear-usuario.component.html',
  styleUrl: './crear-usuario.component.css',
})
export class CrearUsuarioComponent implements OnInit {
  readonly MIN_PASSWORD_LENGTH = 8;
  /** DNI peruano; el nombre de usuario de acceso son solo estos dígitos. */
  readonly MIN_DNI_DIGITS = 8;

  readonly GRADES: Record<string, string[]> = {
    primaria:   ['1ro Primaria', '2do Primaria', '3ro Primaria', '4to Primaria', '5to Primaria', '6to Primaria'],
    secundaria: ['1ro Secundaria', '2do Secundaria', '3ro Secundaria', '4to Secundaria', '5to Secundaria'],
  };

  readonly DEPARTMENTS = [
    'Matemática', 'Lengua y Literatura', 'Ciencias', 'Historia', 'Inglés',
    'Educación Física', 'Arte', 'Música',
  ];

  readonly RELATIONSHIPS = ['Padre', 'Madre', 'Tutor', 'Abuelo', 'Abuela', 'Tío', 'Tía', 'Apoderado'];

  isEditMode = signal(false);
  userId = signal('');
  /** Id de la cuenta (`User`) de la ficha: es otro id que el de alumno, profesor o apoderado. */
  linkedUserId = signal('');
  /** Datos tal como llegaron del servidor. Sin ellos no se deja guardar: se enviaría la ficha vacía. */
  private original = signal<UserFormData | null>(null);
  /** La API guarda el grado en la ficha, pero no mueve la matrícula del año vigente. */
  gradeLocked = signal(false);
  isLoading = signal(false);
  error = signal('');
  success = signal('');
  /** Datos de acceso recién generados, mientras el administrador los copia. */
  access = signal<AccessInfo | null>(null);

  /** Rol actual (resuelto desde la ruta o desde el `tipo` query param legacy). */
  roleKind = signal<RoleKind>('admin');
  strategy = computed<UserFormStrategy>(() => USER_FORM_STRATEGIES[this.roleKind()]);

  /** Clase CSS por rol (look unificado SML; se conserva para trazabilidad). */
  containerRoleClass = computed(() => `crear-usuario-container--${this.roleKind()}`);

  formData = signal<UserFormData>(emptyFormData());

  availableGrades = computed(() => this.GRADES[this.formData().level] ?? []);

  pageTitle = computed(() =>
    this.isEditMode() ? `Editar ${this.strategy().singular}` : `Nuevo ${this.strategy().singular}`
  );
  /** En alta no mostramos subtítulo; en edición un línea corta. */
  pageSubtitle = computed(() =>
    this.isEditMode() ? 'Actualiza solo lo necesario' : ''
  );

  breadcrumbItems = computed(() => [
    { label: this.strategy().listLabel, link: this.strategy().listPath },
    { label: this.pageTitle() },
  ]);

  credentialsRequired = computed(() =>
    this.strategy().requiresCredentials(this.formData(), this.isEditMode())
  );

  showAccessSection = computed(() =>
    this.isEditMode() || this.credentialsRequired() || this.roleKind() === 'student'
  );

  /** Código de acceso que asignará el backend al crear un alumno (s + año + correlativo). */
  studentCodePreview = computed(() => studentAccessCodeExample());

  isStudentForm = computed(() => this.roleKind() === 'student');
  isTeacherForm = computed(() => this.roleKind() === 'teacher');
  isParentForm = computed(() => this.roleKind() === 'parent');
  isAdminForm = computed(() => this.roleKind() === 'admin');

  heroSrc = computed(() => {
    switch (this.roleKind()) {
      case 'teacher': return HERO.teachers;
      case 'parent': return HERO.parents;
      case 'admin': return HERO.admin;
      default: return HERO.students;
    }
  });

  asideFullName = computed(() => {
    const d = this.formData();
    return `${d.firstName} ${d.lastName}`.trim();
  });

  asideInitials = computed(() => {
    const name = this.asideFullName();
    if (!name) return 'SML';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  });

  showOptional = signal(false);

  optionalFilledCount = computed(() => {
    const d = this.formData();
    if (this.roleKind() === 'teacher') {
      return [d.phone, d.teacherCode, d.bio]
        .filter(v => !!String(v ?? '').trim()).length;
    }
    if (this.roleKind() === 'parent') {
      return [d.phone, d.relationship, d.occupation]
        .filter(v => !!String(v ?? '').trim()).length;
    }
    if (this.roleKind() === 'admin') {
      return [d.phone]
        .filter(v => !!String(v ?? '').trim()).length;
    }
    return [d.email, d.phone, d.address, d.birthDate, d.gender]
      .filter(v => !!String(v ?? '').trim()).length;
  });

  studentReadyCount = computed(() => {
    const d = this.formData();
    let n = 0;
    if (usernameFromDni(d.dni).length >= this.MIN_DNI_DIGITS) n++;
    if (d.firstName.trim()) n++;
    if (d.lastName.trim()) n++;
    if (d.level) n++;
    if (d.grade) n++;
    return n;
  });

  teacherReadyCount = computed(() => {
    const d = this.formData();
    let n = 0;
    if (usernameFromDni(d.dni).length >= this.MIN_DNI_DIGITS) n++;
    if (d.firstName.trim()) n++;
    if (d.lastName.trim()) n++;
    if (this.emailReady()) n++;
    return n;
  });

  credentialReadyCount = computed(() => {
    const d = this.formData();
    let n = 0;
    if (usernameFromDni(d.dni).length >= this.MIN_DNI_DIGITS) n++;
    if (d.firstName.trim()) n++;
    if (d.lastName.trim()) n++;
    if (this.emailReady()) n++;
    return n;
  });

  dniReady = computed(() => usernameFromDni(this.formData().dni).length >= this.MIN_DNI_DIGITS);

  emailReady = computed(() => this.isValidEmail(this.formData().email));

  canSubmit = computed(() => !this.isLoading() && (!this.isEditMode() || !!this.original()));

  /** Nadie puede bloquearse a sí mismo desde su propia ficha. */
  isOwnAccount = computed(() => !!this.linkedUserId() && this.linkedUserId() === this.auth.user()?.id);

  toggleOptional() {
    this.showOptional.update(v => !v);
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private adminService: AdminService,
    private auth: AuthService,
  ) {}

  ngOnInit() {
    this.route.data.subscribe(data => {
      const fromData = data['roleKind'] as RoleKind | undefined;
      if (fromData) this.roleKind.set(fromData);
    });

    this.route.queryParams.subscribe(params => {
      const tipo = params['tipo'];
      if (tipo === 'estudiante') this.roleKind.set('student');
      else if (tipo === 'profesor') this.roleKind.set('teacher');
      else if (tipo === 'padre') this.roleKind.set('parent');
    });

    this.route.params.subscribe(params => {
      if (params['id']) {
        this.isEditMode.set(true);
        this.showOptional.set(true);
        this.userId.set(params['id']);
        this.loadUserData(params['id']);
      }
    });
  }

  private loadUserData(id: string) {
    const kindFromRoute = this.route.snapshot.data['roleKind'] as RoleKind | undefined;
    if (kindFromRoute) this.roleKind.set(kindFromRoute);

    this.original.set(null);
    this.fetchFormData(id).subscribe({
      next: (data) => {
        const loaded = { ...emptyFormData(), ...data };
        this.formData.set(loaded);
        this.original.set(loaded);
      },
      error: (err) => this.error.set(
        this.parseError(err) ?? 'No se pudieron cargar los datos. Vuelve a abrir la ficha.',
      ),
    });
  }

  private fetchFormData(id: string): Observable<Partial<UserFormData>> {
    switch (this.roleKind()) {
      case 'student':
        return this.adminService.getStudent(id).pipe(map((s) => {
          this.gradeLocked.set(this.isEnrolledThisYear(s));
          return {
            ...this.accountFields(s.user),
            username:     s.studentCode || s.user?.username || '',
            studentCode:  s.studentCode ?? '',
            dni:          s.dni ?? '',
            grade:        s.grade ?? '',
            level:        (s.level ?? '').toLowerCase(),
            birthDate:    (s.birthDate ?? '').slice(0, 10),
            gender:       s.gender ?? '',
            address:      s.address ?? '',
            bloodType:    s.bloodType ?? '',
            medicalNotes: s.medicalNotes ?? '',
          };
        }));
      case 'teacher':
        return this.adminService.getTeacher(id).pipe(map((t) => ({
          ...this.accountFields(t.user),
          teacherCode: t.teacherCode ?? '',
          bio:         t.bio ?? '',
        })));
      case 'parent':
        return this.adminService.getParent(id).pipe(map((p) => ({
          ...this.accountFields(p.user),
          relationship: p.relationship ?? '',
          occupation:   p.occupation ?? '',
        })));
      default:
        // La API no tiene consulta de una sola cuenta: se busca en la lista de administradores.
        return this.adminService.getAllUsers({ role: 'ADMIN' }).pipe(map(({ data }) => {
          const user = data.find((u) => u.id === id);
          if (!user) throw new Error('Cuenta no encontrada');
          return this.accountFields(user);
        }));
    }
  }

  private accountFields(user: {
    id: string; firstName?: string; lastName?: string; username?: string; email?: string; phone?: string; status?: string;
  } | undefined): Partial<UserFormData> {
    this.linkedUserId.set(user?.id ?? '');
    return {
      firstName: user?.firstName ?? '',
      lastName:  user?.lastName ?? '',
      username:  user?.username ?? '',
      email:     user?.email ?? '',
      phone:     user?.phone ?? '',
      status:    (user?.status as UserFormData['status']) || 'ACTIVE',
    };
  }

  private isEnrolledThisYear(s: StudentItem): boolean {
    return (s.enrollments ?? []).some((e) => e.academicYear?.status === 'ACTIVE');
  }

  hasField(key: FieldKey): boolean {
    return this.strategy().roleFields.includes(key);
  }

  update<K extends keyof UserFormData>(field: K, value: UserFormData[K]) {
    this.formData.update(d => ({ ...d, [field]: value }));
  }

  updateRaw(field: string, value: unknown) {
    this.formData.update(d => ({ ...d, [field]: value as never }));
  }

  onLevelChange(level: string) {
    this.formData.update(d => ({ ...d, level, grade: '' }));
  }

  /** Sincroniza DNI ↔ nombre de usuario (solo dígitos) en alta, excepto alumnos, profesores, padres y administradores. */
  onDniInput(value: string) {
    this.formData.update(d => ({ ...d, dni: value }));
    if (!this.isEditMode() && this.roleKind() !== 'student' && this.roleKind() !== 'teacher' && this.roleKind() !== 'parent' && this.roleKind() !== 'admin') {
      const u = usernameFromDni(value);
      this.formData.update(d => ({ ...d, username: u }));
    }
  }

  dniError(): string {
    if (!this.hasField('dni') || (this.isEditMode() && !this.isStudentForm())) return '';
    const digits = usernameFromDni(this.formData().dni);
    if (!digits) return 'El DNI es obligatorio';
    if (digits.length < this.MIN_DNI_DIGITS) {
      return `El DNI debe tener al menos ${this.MIN_DNI_DIGITS} dígitos`;
    }
    return '';
  }

  emailError(): string {
    if (this.roleKind() === 'student' || (this.isEditMode() && this.roleKind() === 'admin')) return '';
    const email = this.formData().email.trim();
    if (!email) return 'El correo es obligatorio';
    if (!this.isValidEmail(email)) return 'Ingresa un correo válido';
    return '';
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  }

  resetPassword() {
    const id = this.linkedUserId() || this.userId();
    if (!id) return;
    this.adminService.resetUserPassword(id).subscribe({
      next: (res) => this.access.set({
        title: 'Contraseña restablecida',
        username: this.loginName(),
        password: res.tempPassword,
      }),
      error: () => alert('No se pudo resetear la contraseña'),
    });
  }

  onSubmit() {
    this.isLoading.set(true);
    this.error.set('');
    this.success.set('');
    const d = this.formData();

    const problem = this.validate(d);
    if (problem) {
      this.error.set(problem);
      this.isLoading.set(false);
      return;
    }

    if (this.isEditMode()) {
      this.doUpdate(d);
      return;
    }
    this.doCreate(d);
  }

  private validate(d: UserFormData): string {
    // Un alumno antiguo puede no tener DNI; solo se revisa si se está cambiando.
    if (d.dni !== this.original()?.dni && this.dniError()) return this.dniError();
    if (!d.firstName.trim() || !d.lastName.trim()) return 'Nombre y apellido son obligatorios';
    if (this.isStudentForm() && !this.gradeLocked() && (!d.level || !d.grade)) return 'Nivel y grado son obligatorios';
    return this.emailError();
  }

  private doCreate(d: UserFormData) {
    const strategy = this.strategy();
    const dto = strategy.buildCreateDto(d);
    strategy.create(this.adminService, dto).subscribe({
      next: (created) => {
        this.success.set(strategy.successMessage);
        this.isLoading.set(false);
        this.access.set({
          title: strategy.successMessage,
          username: this.createdStudentCode(created) || this.loginName(),
          // Un backend anterior a la contraseña temporal no la devuelve y deja el DNI como inicial.
          password: created.tempPassword ?? usernameFromDni(d.dni),
        });
      },
      error: (err) => {
        this.error.set(this.parseError(err) ?? `Error al crear ${strategy.singular.toLowerCase()}`);
        this.isLoading.set(false);
      },
    });
  }

  /** Al crear, el siguiente paso es la lista; al restablecer, se sigue en la ficha. */
  closeAccess() {
    this.access.set(null);
    if (!this.isEditMode()) void this.router.navigate([this.strategy().listPath]);
  }

  private loginName(): string {
    const { email, username, studentCode } = this.formData();
    return this.roleKind() === 'student' ? studentCode || username : email.trim() || username;
  }

  private createdStudentCode(created: Created<object>): string {
    if (this.roleKind() !== 'student') return '';
    const row = created as { studentCode?: string; username?: string; user?: { username?: string } };
    return row.studentCode || row.user?.username || row.username || '';
  }

  private doUpdate(d: UserFormData) {
    const statusChanged = d.status !== this.original()?.status;
    if (statusChanged && d.status !== 'ACTIVE'
      && !confirm(`${this.asideFullName()} no podrá entrar al portal. ¿Guardar de todos modos?`)) {
      this.isLoading.set(false);
      return;
    }

    let dataSaved = false;
    this.saveData(d).pipe(
      switchMap(() => {
        dataSaved = true;
        return statusChanged ? this.adminService.patchUserStatus(this.linkedUserId(), d.status) : of(null);
      }),
    ).subscribe({
      next: () => this.finishUpdate(),
      error: (err) => {
        const reason = this.parseError(err);
        this.error.set(dataSaved
          ? `Los datos se guardaron, pero no el estado de la cuenta. ${reason ?? 'Vuelve a intentarlo.'}`
          : reason ?? `No se pudo actualizar: ${this.strategy().singular.toLowerCase()}`);
        this.isLoading.set(false);
      },
    });
  }

  /** Cada rol se guarda en su propio endpoint; los textos vacíos se envían para poder borrar un dato. */
  private saveData(d: UserFormData): Observable<unknown> {
    const person = { firstName: d.firstName.trim(), lastName: d.lastName.trim(), phone: d.phone.trim() };
    switch (this.roleKind()) {
      case 'student':
        return this.adminService.updateStudent(this.userId(), {
          ...person,
          ...(d.dni !== this.original()?.dni ? { dni: usernameFromDni(d.dni) } : {}),
          ...(this.gradeLocked() ? {} : { grade: d.grade, level: levelForApi(d.level) }),
          birthDate: d.birthDate || undefined,
          gender: d.gender || undefined,
          address: d.address.trim(),
        });
      case 'teacher':
        return this.adminService.updateTeacher(this.userId(), { ...person, email: d.email.trim(), bio: d.bio.trim() });
      case 'parent':
        return this.adminService.updateParent(this.userId(), {
          ...person,
          email: d.email.trim(),
          relationship: d.relationship || undefined,
          occupation: d.occupation.trim(),
        });
      default:
        return this.adminService.updateUser(this.userId(), person);
    }
  }

  private finishUpdate() {
    this.success.set('Cambios guardados');
    this.isLoading.set(false);
    this.router.navigate([this.strategy().listPath]);
  }

  private parseError(err: unknown): string | null {
    const anyErr = err as { error?: { error?: { message?: string | string[] } } };
    const msg = anyErr?.error?.error?.message;
    if (msg === 'Email already registered') return 'Ese correo ya lo usa otra cuenta.';
    if (Array.isArray(msg)) return msg.join(', ');
    return msg ?? null;
  }
}
