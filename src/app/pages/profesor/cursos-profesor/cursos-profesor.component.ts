import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TeacherService, TeacherCourse } from '../../../services/teacher.service';
import { resolveCourseCoverUrl } from '../../../shared/utils/course-cover';
import { gradeWithLevel } from '../../../shared/utils/grade-label';

@Component({
  selector: 'app-cursos-profesor',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './cursos-profesor.component.html',
  styleUrl: './cursos-profesor.component.css'
})
export class CursosProfesorComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  searchQuery = signal('');
  filterGrade = signal('');
  viewMode = signal<'catalog' | 'list'>('catalog');
  courses = signal<TeacherCourse[]>([]);
  rosterCounts = signal<Record<string, number>>({});
  rosterCountsLoading = signal(false);

  private readonly gradeOrder = [
    '3 años', '4 años', '5 años',
    '1ro Primaria', '2do Primaria', '3ro Primaria', '4to Primaria', '5to Primaria', '6to Primaria',
    '1ro Secundaria', '2do Secundaria', '3ro Secundaria', '4to Secundaria', '5to Secundaria',
  ];

  filteredCourses = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const grade = this.filterGrade();
    return this.courses().filter(c => {
      if (grade && (c.course?.grade ?? '') !== grade) return false;
      if (!q) return true;
      return (
        (c.course?.name ?? '').toLowerCase().includes(q) ||
        (c.course?.code ?? '').toLowerCase().includes(q) ||
        (c.course?.grade ?? '').toLowerCase().includes(q) ||
        (c.course?.level ?? '').toLowerCase().includes(q)
      );
    });
  });

  /** De Inicial a Secundaria y, en cada grado, por nombre. */
  sortedCourses = computed(() =>
    [...this.filteredCourses()].sort(
      (a, b) =>
        this.compareGrades((a.course?.grade ?? '').trim(), (b.course?.grade ?? '').trim()) ||
        this.getCourseName(a).localeCompare(this.getCourseName(b), 'es'),
    ),
  );

  availableGrades = computed(() => {
    const grades = new Set(
      this.courses().map(c => (c.course?.grade ?? '').trim()).filter(Boolean),
    );
    return Array.from(grades).sort((a, b) => this.compareGrades(a, b));
  });

  totalStudents = computed(() =>
    this.courses().reduce((sum, c) => sum + this.getStudentCount(c), 0),
  );

  hasActiveFilters = computed(() => !!this.searchQuery().trim() || !!this.filterGrade());

  constructor(private teacherService: TeacherService) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.teacherService.getCourses().subscribe({
      next: (data) => {
        this.courses.set(data);
        this.loading.set(false);
        this.rosterCountsLoading.set(true);
        this.teacherService.getRosterCountsForCourses(data).subscribe({
          next: (map) => {
            this.rosterCounts.set(map);
            this.rosterCountsLoading.set(false);
          },
          error: () => {
            this.rosterCounts.set({});
            this.rosterCountsLoading.set(false);
          },
        });
      },
      error: () => {
        this.error.set('No se pudieron cargar tus cursos.');
        this.loading.set(false);
      },
    });
  }

  resetFilters() {
    this.searchQuery.set('');
    this.filterGrade.set('');
  }

  getStudentCount(c: TeacherCourse): number {
    const n = this.rosterCounts()[c.id];
    if (n !== undefined) return n;
    return c.students ?? c.studentsCount ?? 0;
  }

  getCourseName(c: TeacherCourse): string {
    return c.course?.name ?? 'Curso';
  }

  coverUrl(c: TeacherCourse): string {
    return resolveCourseCoverUrl({ name: this.getCourseName(c) });
  }

  formatScheduleHint(c: TeacherCourse): string {
    const sched = c.course?.schedule;
    if (!sched?.length) return 'Sin horario';
    return sched
      .slice(0, 3)
      .map(s => `${(s.day ?? '').slice(0, 3)} ${s.startTime ?? ''}–${s.endTime ?? ''}`.trim())
      .filter(Boolean)
      .join(' · ');
  }

  gradeLabel(c: TeacherCourse): string {
    return gradeWithLevel(c.course?.grade, c.course?.level);
  }

  private compareGrades(a: string, b: string): number {
    const ia = this.gradeOrder.indexOf(a);
    const ib = this.gradeOrder.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b, 'es');
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  }
}
