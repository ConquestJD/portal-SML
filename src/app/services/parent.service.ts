import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

function buildParams(f: Record<string, string | number | boolean | undefined>): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(f)) {
    if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
  }
  return p;
}

export interface Child {
  id: string;
  studentCode: string;
  /** ID tabla `Parent` (viene del listado StudentParent) para mensajería u otros flujos. */
  parentRecordId?: string;
  code?: string;
  name?: string;
  grade?: string;
  level?: string;
  section?: string;
  photo?: string;
  status?: string;
  birthDate?: string;
  gender?: string;
  address?: string;
  bloodType?: string;
  medicalNotes?: string;
  user: {
    firstName: string;
    lastName: string;
    avatarUrl?: string;
    email?: string;
    phone?: string;
  };
  enrollments?: {
    enrolledAt?: string;
    section: { name: string; grade: string; level?: string };
    academicYear: { name: string };
  }[];
}

/** Fila de GET /parent/children (StudentParent + student anidado). */
interface StudentParentListRow {
  student: {
    id: string;
    studentCode: string;
    grade?: string | null;
    level?: string | null;
    user: { firstName: string; lastName: string; avatarUrl?: string | null };
    enrollments?: { section: { name: string; grade: string; level?: string }; academicYear: { name: string } }[];
  };
}

export interface ParentPayment {
  id: string; concept: string; description?: string; amount: number;
  status: string; category?: string; dueDate?: string;
  paymentDate?: string; receiptUrl?: string;
}

export interface ParentJustification {
  id: string; reason: string; date: string; status: string;
  submittedAt?: string; notes?: string;
  createdAt?: string; reviewNotes?: string | null;
  attachments?: { id: string; name: string; url?: string }[];
}

export interface ParentPeriod {
  id: string;
  name: string;
  order: number;
}

export interface ParentMaterialFile {
  id: string;
  name: string;
  filename?: string;
  mimeType?: string;
  size?: number;
  createdAt?: string;
}

export interface ParentMaterial {
  id: string;
  title: string;
  description?: string | null;
  periodId?: string | null;
  period?: { id: string; name: string; order?: number } | null;
  files: ParentMaterialFile[];
  createdAt?: string;
}

@Injectable({ providedIn: 'root' })
export class ParentService {
  private readonly url = environment.apiUrl;
  constructor(private http: HttpClient) {}

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http.get<{ success: boolean; data: T }>(`${this.url}${path}`, { params })
      .pipe(map((r: any) => r.data));
  }

  // ─── CHILDREN ─────────────────────────────────────────────────────────────
  getChildren(): Observable<Child[]> {
    return this.get<StudentParentListRow[]>('/parent/children').pipe(
      map((list) => list.map((row) => this.normalizeChild(this.studentRowToChild(row)))),
    );
  }
  getChild(childId: string): Observable<Child> {
    return this.get<Child>(`/parent/children/${childId}`).pipe(
      map(c => this.normalizeChild(c))
    );
  }

  private studentRowToChild(row: StudentParentListRow): Child {
    const s = row.student;
    const raw = row as unknown as Record<string, unknown>;
    const parentRecordId =
      (raw['parentId'] as string | undefined) ??
      ((raw['parent'] as Record<string, unknown> | undefined)?.['id'] as string | undefined);
    return {
      id: s.id,
      studentCode: s.studentCode,
      parentRecordId,
      grade: s.grade ?? undefined,
      level: s.level ?? undefined,
      user: {
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        avatarUrl: s.user.avatarUrl ?? undefined,
      },
      enrollments: s.enrollments,
    };
  }

  private normalizeChild(c: Child): Child {
    const enrollment = c.enrollments?.[0];
    const raw = c as Child & { birthDate?: string; gender?: string; address?: string; bloodType?: string; medicalNotes?: string };
    return {
      ...c,
      name: c.name ?? `${c.user.firstName} ${c.user.lastName}`,
      code: c.code ?? c.studentCode,
      grade: c.grade ?? enrollment?.section?.grade ?? '',
      level: c.level ?? enrollment?.section?.level ?? '',
      photo: c.photo ?? c.user.avatarUrl ?? undefined,
      birthDate: raw.birthDate,
      gender: raw.gender,
      address: raw.address,
      bloodType: raw.bloodType,
      medicalNotes: raw.medicalNotes,
    };
  }

  // ─── COURSES ──────────────────────────────────────────────────────────────
  getChildCourses(childId: string): Observable<unknown[]> {
    return this.get<unknown[]>(`/parent/children/${childId}/courses`);
  }
  getChildCourse(childId: string, courseId: string): Observable<unknown> {
    return this.get<unknown>(`/parent/children/${childId}/courses/${courseId}`);
  }
  getChildCourseUnits(childId: string, courseId: string): Observable<unknown[]> {
    return this.get<unknown[]>(`/parent/children/${childId}/courses/${courseId}/units`);
  }
  getChildCourseMaterials(
    childId: string,
    courseId: string,
  ): Observable<{ periods: ParentPeriod[]; materials: ParentMaterial[] }> {
    return this.get<{ periods: ParentPeriod[]; materials: ParentMaterial[] }>(
      `/parent/children/${childId}/courses/${courseId}/materials`,
    ).pipe(
      map((raw) => {
        const data = raw ?? { periods: [], materials: [] };
        return {
          periods: Array.isArray(data.periods) ? data.periods : [],
          materials: (Array.isArray(data.materials) ? data.materials : []).map((m) =>
            this.normalizeMaterial(m),
          ),
        };
      }),
    );
  }
  getChildCourseTasks(childId: string, courseId: string): Observable<unknown[]> {
    return this.get<unknown[]>(`/parent/children/${childId}/courses/${courseId}/tasks`);
  }

  /** Descarga de material del curso (mismo patrón que el portal estudiante). */
  getChildCourseMaterialDownloadUrl(childId: string, courseId: string, materialId: string): string {
    return `${this.url}/parent/children/${childId}/courses/${courseId}/materials/${materialId}/download`;
  }

  // ─── TASKS ────────────────────────────────────────────────────────────────
  getChildTasks(childId: string, f: { status?: string; search?: string } = {}): Observable<unknown[]> {
    return this.get<unknown[]>(`/parent/children/${childId}/tasks`, buildParams(f));
  }

  // ─── GRADES ───────────────────────────────────────────────────────────────
  getChildGrades(childId: string): Observable<unknown[]> {
    return this.get<unknown[]>(`/parent/children/${childId}/grades`);
  }
  getChildGradesExportUrl(childId: string): string {
    return `${this.url}/parent/children/${childId}/grades/export`;
  }

  // ─── ATTENDANCE ───────────────────────────────────────────────────────────
  getChildAttendance(childId: string): Observable<unknown> {
    return this.get<unknown>(`/parent/children/${childId}/attendance`);
  }

  // ─── JUSTIFICATIONS ───────────────────────────────────────────────────────
  getJustifications(childId: string): Observable<ParentJustification[]> {
    return this.get<ParentJustification[]>(`/parent/children/${childId}/justifications`);
  }
  submitJustification(childId: string, reason: string, date: string, file?: File): Observable<ParentJustification> {
    const fd = new FormData();
    fd.append('reason', reason);
    fd.append('date', date);
    if (file) fd.append('files', file);
    return this.http.post<{ success: boolean; data: ParentJustification }>(
      `${this.url}/parent/children/${childId}/justifications`, fd
    ).pipe(map(r => r.data));
  }

  // ─── PAYMENTS ─────────────────────────────────────────────────────────────
  getPayments(childId: string, f: { status?: string; category?: string; search?: string } = {}): Observable<ParentPayment[]> {
    return this.get<ParentPayment[]>(`/parent/children/${childId}/payments`, buildParams(f));
  }
  getReceiptUrl(childId: string, paymentId: string): string {
    return `${this.url}/parent/children/${childId}/payments/${paymentId}/receipt`;
  }

  private normalizeMaterial(raw: ParentMaterial | Record<string, unknown>): ParentMaterial {
    const m = raw as Record<string, unknown>;
    const filesRaw = Array.isArray(m['files']) ? (m['files'] as Record<string, unknown>[]) : [];
    return {
      id: String(m['id'] ?? ''),
      title: String(m['title'] ?? ''),
      description: m['description'] != null ? String(m['description']) : null,
      periodId: m['periodId'] != null ? String(m['periodId']) : null,
      period: (m['period'] as ParentMaterial['period']) ?? null,
      createdAt: m['createdAt'] != null ? String(m['createdAt']) : undefined,
      files: filesRaw.map((f) => ({
        id: String(f['id'] ?? ''),
        name: String(f['filename'] ?? f['name'] ?? 'Archivo'),
        filename: String(f['filename'] ?? f['name'] ?? 'Archivo'),
        mimeType: f['mimeType'] != null ? String(f['mimeType']) : undefined,
        size: typeof f['size'] === 'number' ? f['size'] : undefined,
        createdAt: f['createdAt'] != null ? String(f['createdAt']) : undefined,
      })),
    };
  }
}
