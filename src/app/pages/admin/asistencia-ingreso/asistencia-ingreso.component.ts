import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { retry, throwError, timeout, timer } from 'rxjs';
import {
  AdminService,
  CampusAttendanceDay,
  CampusScanResult,
  CampusScanStudent,
} from '../../../services/admin.service';
import { AdminAvatarComponent, AdminIconComponent, gradeName, initials, personName } from '../_shared';
import { GateReaderInfo, GateReaderWatch } from './gate-reader';

const SCAN_TIMEOUT_MS = 10_000;

/** Sin red, sin respuesta a tiempo o servidor caído: el carnet puede ser válido y toca reintentar. */
function isConnectionProblem(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  return status === undefined || status === 0 || status >= 500;
}

@Component({
  selector: 'app-asistencia-ingreso',
  standalone: true,
  imports: [AdminAvatarComponent, AdminIconComponent],
  templateUrl: './asistencia-ingreso.component.html',
  styleUrl: './asistencia-ingreso.component.css',
})
export class AsistenciaIngresoComponent implements OnInit, OnDestroy {
  @ViewChild('scanInput') scanInput?: ElementRef<HTMLInputElement>;

  clock = signal('');
  scanning = signal(false);
  error = signal('');
  day = signal<CampusAttendanceDay | null>(null);
  last = signal<CampusScanResult | null>(null);
  flash = signal<'ok' | 'late' | 'dup' | 'err' | ''>('');
  readerReady = signal(false);
  readerInfo = signal<GateReaderInfo | null>(null);
  pairing = signal(false);
  pairError = signal('');
  logOpen = signal(false);

  recent = computed(() => this.day()?.records ?? []);
  readerSupported = computed(() => this.watch.supported);

  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly router = inject(Router);
  private readonly admin = inject(AdminService);
  private readonly watch = new GateReaderWatch();
  private buffer = '';
  /** Carnets leídos mientras se registra otro: se atienden en orden para no perder ninguno. */
  private queue: string[] = [];
  private current = '';
  private lastKeyAt = 0;
  private clockTimer?: ReturnType<typeof setInterval>;
  private pollTimer?: ReturnType<typeof setInterval>;

  ngOnInit() {
    if (!this.browser) return;
    document.body.style.overflow = 'hidden';
    this.tickClock();
    this.clockTimer = setInterval(() => this.tickClock(), 1000);
    this.loadDay();
    this.pollTimer = setInterval(() => this.loadDay(), 20000);
    this.watch.start((ready, info) => {
      this.readerReady.set(ready);
      this.readerInfo.set(info);
      if (ready) {
        this.pairError.set('');
        queueMicrotask(() => this.focusScanner());
      }
    });
  }

  ngOnDestroy() {
    if (this.browser) document.body.style.overflow = '';
    this.watch.stop();
    clearInterval(this.clockTimer);
    clearInterval(this.pollTimer);
  }

  close() {
    void this.router.navigate(['/admin/asistencia-ingreso']);
  }

  toggleLog() {
    this.logOpen.update((v) => !v);
    queueMicrotask(() => this.focusScanner());
  }

  async pairReader() {
    this.pairing.set(true);
    this.pairError.set('');
    try {
      await this.watch.pair();
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === 'NotFoundError') {
        this.pairError.set('Conecta el ZKTeco ZKB209 al USB y elige ese dispositivo en la lista.');
      } else {
        this.pairError.set(
          (err as Error)?.message || 'No se pudo detectar el lector. Prueba en Chrome y con el cable USB.',
        );
      }
    } finally {
      this.pairing.set(false);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (this.logOpen()) {
        this.logOpen.set(false);
        return;
      }
      this.close();
      return;
    }

    if (!this.readerReady()) return;

    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      if (target !== this.scanInput?.nativeElement) return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    const now = Date.now();
    if (now - this.lastKeyAt > 60) this.buffer = '';
    this.lastKeyAt = now;

    if (event.key === 'Enter') {
      const code = this.buffer.trim();
      this.buffer = '';
      event.preventDefault();
      if (code) this.submitCode(code);
      return;
    }
    if (event.key.length === 1) {
      this.buffer += event.key;
      event.preventDefault();
    }
  }

  onHiddenInput(event: Event) {
    if (!this.readerReady()) return;
    const input = event.target as HTMLInputElement;
    const code = (input.value ?? '').trim();
    if (!code) return;
    input.value = '';
    this.submitCode(code);
  }

  focusScanner() {
    if (!this.readerReady()) return;
    this.scanInput?.nativeElement.focus();
  }

  loadDay() {
    this.admin.getCampusAttendance().subscribe({
      next: (day) => this.day.set(day),
      error: () => {},
    });
  }

  submitCode(raw: string) {
    const code = raw.replace(/[\u0000-\u001F]/g, '').trim();
    if (!code || !this.readerReady()) return;
    // El lector repite el código si el carnet se queda apoyado.
    if (code === this.current || this.queue.includes(code)) return;
    this.queue.push(code);
    this.registerNext();
  }

  private registerNext() {
    if (this.scanning()) return;
    const code = this.queue.shift();
    if (!code) return;
    this.current = code;
    this.scanning.set(true);
    this.error.set('');
    // Repetir es seguro: la API marca como repetido un ingreso que ya registró.
    this.admin.scanCampusAttendance(code).pipe(
      timeout(SCAN_TIMEOUT_MS),
      retry({ count: 2, delay: (err) => (isConnectionProblem(err) ? timer(800) : throwError(() => err)) }),
    ).subscribe({
      next: (result) => {
        this.last.set(result);
        this.flash.set(result.duplicate ? 'dup' : result.status === 'LATE' ? 'late' : 'ok');
        this.finishScan();
        this.loadDay();
      },
      error: (err) => {
        this.last.set(null);
        this.flash.set('err');
        this.error.set(isConnectionProblem(err)
          ? `Sin conexión: el ingreso de ${code} no se registró. Vuelve a pasar ese carnet.`
          : err?.error?.error?.message ?? 'No se reconoció el carnet. Vuelve a acercarlo al lector.');
        this.finishScan();
      },
    });
  }

  private finishScan() {
    this.current = '';
    this.scanning.set(false);
    this.focusScanner();
    this.registerNext();
  }

  initialsOf({ student }: { student: CampusScanStudent }): string {
    return initials(personName({ firstName: student.firstName, lastName: student.lastName, name: student.fullName }));
  }

  statusLabel(hit: CampusScanResult): string {
    if (hit.duplicate) return 'Ya registrado';
    return hit.status === 'LATE' ? 'Tardanza' : 'A tiempo';
  }

  rowStatus(status: string): string {
    return status === 'LATE' ? 'Tardanza' : 'A tiempo';
  }

  formatTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  }

  gradeLine(grade: string, level: string): string {
    // El grado ya suele traer su nivel: «1ro Primaria».
    const name = gradeName(grade);
    return [name, name.toLowerCase().includes(level?.toLowerCase()) ? '' : level].filter(Boolean).join(', ');
  }

  private tickClock() {
    this.clock.set(
      new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }),
    );
  }
}
