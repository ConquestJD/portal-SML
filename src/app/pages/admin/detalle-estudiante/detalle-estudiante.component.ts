import { DecimalPipe, Location } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AdminService, ParentItem, StudentItem, StudentPaymentItem } from '../../../services/admin.service';
import { FileDownloadService } from '../../../services/file-download.service';
import { uploadErrorMessage } from '../../../shared/utils/upload-error';
import {
  AdminAccountComponent, Load, Notice, PEOPLE_SHARED, ageOn, byLastName, dayAndMonth, formatMoney, fullName, initials,
  limaToday, longDate, matchesWords, momentDate, personName, plural, rememberTab, serverMessage, takeNotice,
} from '../_shared';
import {
  PASSING_SCORE, RawAttendance, RawDocument, RawEnrollment, RawFamily, RawGrade, attendanceByYear, gradesByYear,
  paymentsByYear, toFamily,
} from './detalle-estudiante.data';

const TABS = [
  { id: 'ficha', label: 'Ficha' },
  { id: 'estudios', label: 'Notas' },
  { id: 'asistencia', label: 'Asistencia' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos' },
];

const ENROLLMENT: Record<string, string> = {
  ACTIVE: 'Matriculado', WITHDRAWN: 'Retirado', TRANSFERRED: 'Trasladado', COMPLETED: 'Completado',
};

const NEW_PAYMENT = { concept: '', amount: '', status: 'PAID', category: 'matricula' };

@Component({
  selector: 'app-detalle-estudiante',
  standalone: true,
  imports: [DecimalPipe, FormsModule, RouterLink, AdminAccountComponent, ...PEOPLE_SHARED],
  templateUrl: './detalle-estudiante.component.html',
  styleUrl: './detalle-estudiante.component.css',
})
export class DetalleEstudianteComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly admin = inject(AdminService);
  private readonly downloads = inject(FileDownloadService);
  private studentId = '';

  protected readonly tabs = TABS;
  protected readonly tab = signal('ficha');
  protected readonly student = signal<StudentItem | null>(null);
  protected readonly failed = signal(false);
  protected readonly notice = signal<Notice | null>(takeNotice());

  protected readonly name = computed(() => personName(this.student()));
  protected readonly fullName = computed(() => fullName(this.name()));
  protected readonly initials = computed(() => this.student() ? initials(this.name()) : '');
  protected readonly plural = plural;
  protected readonly passing = PASSING_SCORE;
  protected readonly money = formatMoney;
  protected readonly longDate = longDate;
  protected readonly momentDate = momentDate;
  protected readonly dayAndMonth = dayAndMonth;

  /** Grado y sección de la matrícula que se está mostrando. */
  protected readonly place = computed(() => {
    const { grade, section } = this.student() ?? {};
    return grade ? `${grade}${section ? ' ' + section : ''}` : '';
  });
  protected readonly born = computed(() => {
    const date = this.student()?.birthDate;
    return date ? `${longDate(date)} (${plural(ageOn(date), 'año', 'años')})` : '';
  });
  protected readonly gender = computed(() =>
    ({ M: 'Masculino', F: 'Femenino' } as Record<string, string>)[this.student()?.gender ?? ''] ?? this.student()?.gender ?? '');
  protected readonly withdrawnAt = computed(() => {
    const list = this.student()?.enrollments ?? [];
    return momentDate((list.find(e => e.academicYear?.status === 'ACTIVE') ?? list[0])?.withdrawnAt);
  });

  ngOnInit() {
    this.studentId = this.route.snapshot.paramMap.get('id') ?? '';
    this.loadStudent();
    this.selectTab(this.route.snapshot.queryParamMap.get('tab') ?? 'ficha');
  }

  protected loadStudent() {
    this.failed.set(false);
    this.admin.getStudent(this.studentId).subscribe({
      next: student => this.student.set(student),
      error: () => this.failed.set(true),
    });
  }

  selectTab(id: string) {
    const tab = TABS.some(t => t.id === id) ? id : 'ficha';
    this.tab.set(tab);
    rememberTab(this.location, tab, 'ficha');
    this.loadTab(tab);
  }

  protected loadTab(tab = this.tab()) {
    if (tab === 'ficha') this.loadFamily();
    if (tab === 'estudios') this.loadStudies();
    if (tab === 'asistencia') this.fetch(this.admin.getStudentAttendance(this.studentId), this.attendance, this.attendanceState);
    if (tab === 'pagos') this.loadPayments();
    if (tab === 'documentos') this.loadDocuments();
  }

  /** Pide una parte de la ficha. Un fallo se dice: no puede confundirse con «sin registros». */
  private fetch<T>(request: Observable<unknown>, into: { set(value: T): void }, state: { set(value: Load): void }) {
    request.subscribe({
      next: data => {
        into.set((data ?? []) as T);
        state.set('ready');
      },
      error: () => state.set('failed'),
    });
  }

  // ── Familia ─────────────────────────────────────────────────────────────────

  private readonly familyLinks = signal<RawFamily[]>([]);
  protected readonly familyState = signal<Load>('loading');
  protected readonly family = computed(() => toFamily(this.familyLinks()));

  private loadFamily() {
    this.fetch(this.admin.getStudentParents(this.studentId), this.familyLinks, this.familyState);
  }

  removeParent(parent: { id: string; name?: string }) {
    if (!confirm(`¿Quitar a ${parent.name || 'este apoderado'} de la familia de ${this.fullName() || 'este estudiante'}? Ya no podrá ver su información en el portal.`)) return;
    this.notice.set(null);
    this.admin.unlinkParent(this.studentId, parent.id).subscribe({
      next: () => this.loadFamily(),
      error: err => this.fail(err, 'No se pudo quitar al apoderado. Vuelve a intentarlo.'),
    });
  }

  protected readonly linking = signal(false);
  protected readonly parentsState = signal<Load>('loading');
  protected readonly parentQuery = signal('');
  protected readonly parentId = signal('');
  protected readonly linkError = signal('');
  protected readonly saving = signal(false);
  private readonly allParents = signal<ParentItem[]>([]);

  /** Padres que aún no están en la familia de este estudiante. */
  protected readonly parentOptions = computed(() => {
    const linked = new Set(this.family().map(member => member.id));
    return this.allParents()
      .filter(parent => !linked.has(parent.id))
      .map(parent => ({ id: parent.id, name: personName(parent), phone: parent.phone ?? '', email: parent.email ?? '' }))
      .filter(parent => matchesWords(this.parentQuery(), fullName(parent.name), parent.phone, parent.email))
      .sort((a, b) => byLastName(a.name, b.name));
  });

  protected openLink() {
    this.parentQuery.set('');
    this.parentId.set('');
    this.linkError.set('');
    this.parentsState.set('loading');
    this.linking.set(true);
    this.admin.getAllParents().subscribe({
      next: ({ data }) => {
        this.allParents.set(data);
        this.parentsState.set('ready');
      },
      error: () => this.parentsState.set('failed'),
    });
  }

  protected linkParent() {
    if (!this.parentId()) {
      this.linkError.set('Elige a un padre o apoderado de la lista.');
      return;
    }
    this.linkError.set('');
    this.saving.set(true);
    this.admin.linkParent(this.studentId, this.parentId()).subscribe({
      next: () => {
        this.saving.set(false);
        this.linking.set(false);
        this.loadFamily();
      },
      error: err => {
        this.saving.set(false);
        this.linkError.set(serverMessage(err) || 'No se pudo vincular. Vuelve a intentarlo.');
      },
    });
  }

  // ── Notas y matrículas ──────────────────────────────────────────────────────

  private readonly rawGrades = signal<RawGrade[]>([]);
  private readonly enrollments = signal<RawEnrollment[]>([]);
  protected readonly gradesState = signal<Load>('loading');
  protected readonly historyState = signal<Load>('loading');
  protected readonly gradeYears = computed(() => gradesByYear(this.rawGrades(), this.enrollments()));
  protected readonly history = computed(() => this.enrollments().map(e => ({
    id: e.id,
    year: e.academicYear?.name ?? '',
    place: [e.section?.grade, e.section?.name].filter(Boolean).join(' '),
    state: ENROLLMENT[e.status] ?? e.status,
    date: momentDate(e.withdrawnAt ?? e.enrolledAt),
  })));

  private loadStudies() {
    this.fetch(this.admin.getStudentGrades(this.studentId), this.rawGrades, this.gradesState);
    this.fetch(this.admin.getStudentAcademicHistory(this.studentId), this.enrollments, this.historyState);
  }

  // ── Asistencia ──────────────────────────────────────────────────────────────

  private readonly attendance = signal<RawAttendance[]>([]);
  protected readonly attendanceState = signal<Load>('loading');
  protected readonly attendanceYears = computed(() => attendanceByYear(this.attendance()));
  protected readonly showAllClasses = signal(false);

  // ── Pagos ───────────────────────────────────────────────────────────────────

  private readonly payments = signal<StudentPaymentItem[]>([]);
  protected readonly paymentsState = signal<Load>('loading');
  protected readonly paymentYears = computed(() => paymentsByYear(this.payments()));
  protected readonly busyPayment = signal('');

  private loadPayments() {
    this.fetch(this.admin.getStudentPayments(this.studentId), this.payments, this.paymentsState);
  }

  protected isOpen(payment: StudentPaymentItem): boolean {
    return payment.status === 'PENDING' || payment.status === 'OVERDUE';
  }

  protected paymentState(payment: StudentPaymentItem): string {
    switch (payment.status) {
      case 'PAID': return payment.paidAt ? `Pagado el ${dayAndMonth(limaToday(new Date(payment.paidAt)))}` : 'Pagado';
      case 'OVERDUE': return 'En retraso';
      case 'CANCELLED': return 'Omitido';
      default: return payment.dueDate ? 'Por vencer' : 'Pendiente';
    }
  }

  protected markPaid(payment: StudentPaymentItem) {
    if (confirm(`¿Registrar como pagado: ${payment.concept}, S/ ${formatMoney(payment.amount)}? La fecha de pago será hoy.`)) {
      this.setPayment(payment, 'PAID');
    }
  }

  protected restore(payment: StudentPaymentItem) {
    if (confirm(`¿Volver a cobrar ${payment.concept}?`)) this.setPayment(payment, 'PENDING');
  }

  protected readonly omitting = signal<StudentPaymentItem | null>(null);
  protected readonly omitReason = signal('');

  protected askOmit(payment: StudentPaymentItem) {
    this.omitReason.set('');
    this.omitting.set(payment);
  }

  protected omit() {
    const payment = this.omitting();
    if (payment) this.setPayment(payment, 'CANCELLED', this.omitReason().trim() || 'Omitido');
  }

  private setPayment(payment: StudentPaymentItem, status: string, notes?: string) {
    this.notice.set(null);
    this.busyPayment.set(payment.id);
    this.admin.updateStudentPayment(this.studentId, payment.id, status, notes).subscribe({
      next: updated => {
        this.payments.update(list => list.map(p => p.id === payment.id ? { ...p, ...updated } : p));
        this.busyPayment.set('');
        this.omitting.set(null);
      },
      error: err => {
        this.busyPayment.set('');
        this.omitting.set(null);
        this.fail(err, `No se pudo actualizar ${payment.concept}. Vuelve a intentarlo.`);
      },
    });
  }

  protected readonly adding = signal(false);
  protected readonly payment = signal(NEW_PAYMENT);
  protected readonly paymentError = signal('');

  protected openPayment() {
    this.payment.set(NEW_PAYMENT);
    this.paymentError.set('');
    this.adding.set(true);
  }

  protected updatePayment(field: keyof typeof NEW_PAYMENT, value: string | number | null) {
    this.payment.update(form => ({ ...form, [field]: String(value ?? '') }));
  }

  protected registerPayment() {
    const { concept, amount, status, category } = this.payment();
    const value = Number(amount);
    if (!concept.trim()) return this.paymentError.set('Escribe el concepto del pago.');
    if (!Number.isFinite(value) || value <= 0) return this.paymentError.set('El monto debe ser mayor que 0.');
    this.paymentError.set('');
    this.saving.set(true);
    this.admin.registerStudentPayment(this.studentId, { concept: concept.trim(), amount: value, status, category }).subscribe({
      next: () => {
        this.saving.set(false);
        this.adding.set(false);
        this.notice.set({ text: `Se registró ${concept.trim()}.` });
        this.loadPayments();
      },
      error: err => {
        this.saving.set(false);
        this.paymentError.set(serverMessage(err) || 'No se pudo registrar el pago. Vuelve a intentarlo.');
      },
    });
  }

  // ── Documentos ──────────────────────────────────────────────────────────────

  private readonly rawDocuments = signal<RawDocument[]>([]);
  protected readonly documentsState = signal<Load>('loading');
  protected readonly documents = computed(() => this.rawDocuments().map(doc => ({
    id: doc.id, name: doc.filename ?? doc.name ?? 'Documento', size: fileSize(doc.size), date: momentDate(doc.createdAt),
  })));

  private loadDocuments() {
    this.fetch(this.admin.getStudentDocuments(this.studentId), this.rawDocuments, this.documentsState);
  }

  protected readonly showUploadModal = signal(false);
  readonly selectedFile = signal<File | null>(null);
  readonly isUploading = signal(false);
  protected readonly uploadError = signal('');

  openUploadModal() {
    this.selectedFile.set(null);
    this.uploadError.set('');
    this.showUploadModal.set(true);
  }

  onFileSelected(event: Event) {
    this.selectedFile.set((event.target as HTMLInputElement).files?.[0] ?? null);
    this.uploadError.set('');
  }

  uploadDocument() {
    const file = this.selectedFile();
    if (!file) return this.uploadError.set('Elige un archivo.');
    this.uploadError.set('');
    this.isUploading.set(true);
    this.admin.uploadStudentDocuments(this.studentId, [file]).subscribe({
      next: () => {
        this.isUploading.set(false);
        this.showUploadModal.set(false);
        this.loadDocuments();
      },
      error: err => {
        this.isUploading.set(false);
        this.uploadError.set(uploadErrorMessage(err, 'No se pudo subir el documento. Vuelve a intentarlo.'));
      },
    });
  }

  protected download(doc: { id: string; name: string }) {
    this.notice.set(null);
    this.downloads.save(this.admin.getDocumentDownloadUrl(this.studentId, doc.id), doc.name).subscribe({
      error: (err: Error) => this.notice.set({ text: err.message, error: true }),
    });
  }

  deleteDocument(doc: { id: string; name?: string }) {
    if (!confirm(`¿Borrar «${doc.name || 'este documento'}»? No se puede recuperar.`)) return;
    this.notice.set(null);
    this.admin.deleteStudentDocument(this.studentId, doc.id).subscribe({
      next: () => this.loadDocuments(),
      error: err => this.fail(err, 'No se pudo borrar el documento. Vuelve a intentarlo.'),
    });
  }

  private fail(err: unknown, text: string) {
    this.notice.set({ text: serverMessage(err) || text, error: true });
  }
}

function fileSize(size?: number): string {
  if (!size) return '';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / 1024 / 1024).toLocaleString('es-PE', { maximumFractionDigits: 1 })} MB`;
}
