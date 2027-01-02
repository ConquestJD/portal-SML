import { Location } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, map, of, switchMap } from 'rxjs';
import { AdminService, Created, StudentItem } from '../../../services/admin.service';
import { AuthService } from '../../../services/auth.service';
import { gradeLevel } from '../../../shared/utils/grade-progression';
import {
  AccessInfo, AdminRecordCardComponent, IconName, PEOPLE_SHARED, RoleKind, ageOn, goBackTo, initials, leaveNotice, longDate,
  plural, serverMessage,
} from '../_shared';
import { Field, FieldKey, formAreas } from './user-form.fields';
import {
  USER_FORM_STRATEGIES, UserFormData, UserFormStrategy, emptyFormData, levelForApi, usernameFromDni,
} from './user-form.strategies';

/** DNI peruano: 8 dígitos. Un carné de extranjería tiene más. */
const MIN_DNI_DIGITS = 8;

@Component({
  selector: 'app-crear-usuario',
  standalone: true,
  imports: [FormsModule, AdminRecordCardComponent, ...PEOPLE_SHARED],
  templateUrl: './crear-usuario.component.html',
  styleUrl: './crear-usuario.component.css',
})
export class CrearUsuarioComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly adminService = inject(AdminService);
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  isEditMode = signal(false);
  userId = signal('');
  /** Id de la cuenta (`User`) de la ficha: es otro id que el de alumno, profesor o apoderado. */
  linkedUserId = signal('');
  /** Datos tal como llegaron del servidor. Sin ellos no se deja guardar: se enviaría la ficha vacía. */
  private original = signal<UserFormData | null>(null);
  /** La API guarda el grado en la ficha, pero no mueve la matrícula del año vigente. */
  gradeLocked = signal(false);
  isLoading = signal(false);
  /** Fallo del servidor. Lo que falta por llenar se dice junto a cada campo. */
  error = signal('');
  success = signal('');
  /** Datos de acceso recién generados, mientras el administrador los copia. */
  access = signal<AccessInfo | null>(null);

  /** Rol actual (resuelto desde la ruta o desde el `tipo` query param legacy). */
  roleKind = signal<RoleKind>('admin');
  strategy = computed<UserFormStrategy>(() => USER_FORM_STRATEGIES[this.roleKind()]);

  formData = signal<UserFormData>(emptyFormData());

  readonly fullName = computed(() => `${this.formData().firstName} ${this.formData().lastName}`.trim());
  /** Nombre guardado: el título no cambia mientras se escribe. */
  readonly savedName = computed(() => {
    const saved = this.original();
    return saved ? `${saved.firstName} ${saved.lastName}`.trim() : '';
  });
  readonly pageTitle = computed(() => `${this.isEditMode() ? 'Editar' : 'Nuevo'} ${this.strategy().singular.toLowerCase()}`);
  readonly areas = computed(() => formAreas(this.roleKind(), {
    edit: this.isEditMode(), gradeLocked: this.gradeLocked(), own: this.isOwnAccount(),
    grade: this.original()?.grade ?? '', username: this.original()?.username ?? '',
  }));

  // ── Tarjeta de la persona, que se llena mientras se escribe ─────────────────

  protected readonly initials = computed(() => {
    const { firstName, lastName } = this.formData();
    return this.fullName() ? initials({ firstName: firstName.trim(), lastName: lastName.trim() }) : '';
  });
  protected readonly cardLine = computed(() => {
    const { grade, relationship } = this.formData();
    switch (this.roleKind()) {
      case 'student': return grade || 'Sin grado elegido';
      case 'parent': return relationship || 'Padre o apoderado';
      default: return this.strategy().singular;
    }
  });
  protected readonly details = computed(() => {
    const { dni, birthDate, phone, email, address, occupation } = this.formData();
    const born = birthDate ? `${longDate(birthDate)} (${plural(ageOn(birthDate), 'año', 'años')})` : '';
    const all: { icon: IconName; label: string; value: string }[] = [
      { icon: 'id', label: 'DNI', value: dni.trim() },
      { icon: 'cake', label: 'Nacimiento', value: born },
      { icon: 'phone', label: 'Teléfono', value: phone.trim() },
      { icon: 'mail', label: 'Correo', value: email.trim() },
      { icon: 'briefcase', label: 'Ocupación', value: occupation.trim() },
      { icon: 'pin', label: 'Dirección', value: address.trim() },
    ];
    return all.filter(detail => detail.value);
  });
  /** Campos obligatorios que siguen vacíos: "Nombres, Apellidos y DNI". */
  protected readonly missing = computed(() => {
    const labels = this.areas().flatMap(area => area.fields)
      .filter(field => this.problems()[field.key] && !this.formData()[field.key]).map(field => field.label);
    const last = labels.pop() ?? '';
    return labels.length ? `${labels.join(', ')} y ${last}` : last;
  });

  canSubmit = computed(() => !this.isLoading() && (!this.isEditMode() || !!this.original()));

  /** Nadie puede bloquearse a sí mismo desde su propia ficha. */
  isOwnAccount = computed(() => !!this.linkedUserId() && this.linkedUserId() === this.auth.user()?.id);

  // ── Lo que falta por llenar ─────────────────────────────────────────────────

  private readonly visited = signal<ReadonlySet<FieldKey>>(new Set());
  private readonly submitted = signal(false);
  private readonly problems = computed(() => this.findProblems(this.formData()));

  /** El error de un campo, solo cuando ya se pasó por él o se intentó guardar. */
  problem(key: FieldKey): string {
    return this.submitted() || this.visited().has(key) ? this.problems()[key] ?? '' : '';
  }

  leave(key: FieldKey) {
    // Pasar por un campo vacío no es un error todavía: se dirá al guardar.
    if (this.formData()[key]) this.visited.update(keys => new Set(keys).add(key));
  }

  private findProblems(d: UserFormData): Partial<Record<FieldKey, string>> {
    const problems: Partial<Record<FieldKey, string>> = {};
    if (!d.firstName.trim()) problems.firstName = 'Escribe los nombres.';
    if (!d.lastName.trim()) problems.lastName = 'Escribe los apellidos.';

    // Un alumno antiguo puede no tener DNI; solo se revisa si se está cambiando.
    const asksDni = !this.isEditMode() || (this.isStudentForm() && d.dni !== this.original()?.dni);
    const digits = usernameFromDni(d.dni).length;
    if (asksDni && !digits) problems.dni = 'Escribe el DNI.';
    else if (asksDni && digits < MIN_DNI_DIGITS) problems.dni = `Debe tener al menos ${MIN_DNI_DIGITS} dígitos.`;

    if (this.isStudentForm() && !this.gradeLocked() && (!d.level || !d.grade)) problems.grade = 'Elige el grado.';

    const email = d.email.trim();
    const emailFixed = this.isEditMode() && (this.isStudentForm() || this.roleKind() === 'admin');
    if (!emailFixed && !email && !this.isStudentForm()) problems.email = 'Escribe el correo.';
    else if (!emailFixed && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.email = 'Debe ser como nombre@correo.com.';
    return problems;
  }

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

  private isStudentForm(): boolean {
    return this.roleKind() === 'student';
  }

  update<K extends keyof UserFormData>(field: K, value: UserFormData[K]) {
    this.formData.update(d => ({ ...d, [field]: value }));
  }

  /** Lo que se escribe o elige en un campo. El nivel sale del grado: no se pregunta dos veces. */
  protected edit({ key }: Field, value: string) {
    this.formData.update(d => ({
      ...d, [key]: value, ...(key === 'grade' ? { level: value ? gradeLevel(value).toLowerCase() : '' } : {}),
    }));
  }

  resetPassword() {
    const id = this.linkedUserId();
    if (!id) return;
    const name = this.savedName();
    if (!confirm(`¿Crear una contraseña temporal para ${name}? La actual dejará de funcionar y se cerrarán sus sesiones.`)) return;
    this.error.set('');
    this.adminService.resetUserPassword(id).subscribe({
      next: (res) => this.access.set({
        title: `Contraseña nueva de ${name}`,
        username: this.loginName(),
        password: res.tempPassword,
      }),
      error: () => this.error.set('No se pudo restablecer la contraseña. Vuelve a intentarlo.'),
    });
  }

  onSubmit() {
    if (!this.canSubmit()) return;
    this.submitted.set(true);
    this.error.set('');
    this.success.set('');
    const d = this.formData();

    const missing = this.areas().flatMap(area => area.fields).find(field => this.problems()[field.key]);
    if (missing) {
      this.host.querySelector<HTMLElement>(`#field-${missing.key}`)?.focus();
      return;
    }

    this.isLoading.set(true);
    if (this.isEditMode()) this.doUpdate(d);
    else this.doCreate(d);
  }

  private doCreate(d: UserFormData) {
    const strategy = this.strategy();
    const dto = strategy.buildCreateDto(d);
    strategy.create(this.adminService, dto).subscribe({
      next: (created) => {
        this.success.set(`Se registró a ${this.fullName()}`);
        this.isLoading.set(false);
        this.access.set({
          title: this.success(),
          username: this.createdStudentCode(created) || this.loginName(),
          // Un backend anterior a la contraseña temporal no la devuelve y deja el DNI como inicial.
          password: created.tempPassword ?? usernameFromDni(d.dni),
        });
      },
      error: (err) => {
        this.error.set(this.parseError(err) ?? 'No se pudo registrar. Vuelve a intentarlo.');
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
      && !confirm(`${this.fullName()} no podrá entrar al portal. ¿Guardar de todos modos?`)) {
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
          : reason ?? 'No se pudieron guardar los cambios. Vuelve a intentarlo.');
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
    this.success.set(`Se guardaron los datos de ${this.fullName()}.`);
    this.isLoading.set(false);
    leaveNotice({ text: this.success() });
    this.goBack();
  }

  /** A la pantalla de la que se vino: la ficha o la lista. Un administrador no tiene ficha. */
  protected goBack() {
    const { listPath } = this.strategy();
    const paths = this.isEditMode() && this.roleKind() !== 'admin' ? [`${listPath}/${this.userId()}`, listPath] : [listPath];
    goBackTo(this.router, this.location, ...paths);
  }

  private parseError(err: unknown): string | null {
    const message = serverMessage(err);
    if (message === 'Email already registered') return 'Ese correo ya lo usa otra cuenta.';
    return message || null;
  }
}
