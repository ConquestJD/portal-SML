import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AnnouncementService, Announcement } from '../../../services/announcement.service';
import { tileDay, tileMonth } from '../../../shared/utils/date-tile';

@Component({
  selector: 'app-comunicados-profesor',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './comunicados-profesor.component.html',
  styleUrl: './comunicados-profesor.component.css'
})
export class ComunicadosProfesorComponent implements OnInit {
  loading = signal(true);
  error = signal('');
  searchQuery = signal('');
  filterType = signal('');
  filter = signal<'todos' | 'sin-leer' | 'urgentes'>('todos');
  announcements = signal<Announcement[]>([]);

  unreadCount = computed(() => this.announcements().filter(a => !a.isRead).length);
  urgentCount = computed(() => this.announcements().filter(a => a.urgent).length);

  comunicados = computed(() => {
    const list = this.announcements();
    if (this.filter() === 'sin-leer') return list.filter(a => !a.isRead);
    if (this.filter() === 'urgentes') return list.filter(a => a.urgent);
    return list;
  });

  readonly tileDay = tileDay;
  readonly tileMonth = tileMonth;

  constructor(private announcementService: AnnouncementService) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.announcementService.getAnnouncements({
      search: this.searchQuery() || undefined,
      type: this.filterType() || undefined,
      page: 1,
      pageSize: 20
    }).subscribe({
      next: ({ data }) => { this.announcements.set(data); this.loading.set(false); },
      error: () => { this.error.set('Error al cargar comunicados'); this.loading.set(false); }
    });
  }

  /** Los comunicados de la dirección pueden traer etiquetas: aquí se lee solo el texto. */
  plainText(content?: string): string {
    return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  markAsRead(id: string) {
    this.announcementService.markAsRead(id).subscribe({
      next: () => this.announcements.update(list =>
        list.map(a => a.id === id ? { ...a, isRead: true } : a)
      )
    });
  }
}
