import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ParentService } from '../../../services/parent.service';
import { FileDownloadService } from '../../../services/file-download.service';
import { PagosComponent } from './pagos.component';

/** Así llegan los pagos del servidor: el nombre en `description` y la fecha de pago en `paidAt`. */
const PAGOS = [
  { id: 'a', description: 'Pensión Octubre 2026', amount: 250, status: 'PAID', category: 'pension', dueDate: '2026-10-05T17:00:00.000Z', paidAt: '2026-10-03T15:00:00.000Z' },
  { id: 'b', description: 'Pensión Noviembre 2026', amount: 250, status: 'OVERDUE', category: 'pension', dueDate: '2026-11-05T17:00:00.000Z' },
  { id: 'c', description: 'Uniforme', amount: 80, status: 'CANCELLED', category: 'otros', dueDate: '2026-11-20T00:00:00.000Z' },
];

describe('PagosComponent', () => {
  const abrir = () => {
    TestBed.configureTestingModule({
      imports: [PagosComponent],
      providers: [
        { provide: FileDownloadService, useValue: {} },
        {
          provide: ParentService,
          useValue: {
            getChildren: () => of([{ id: 'h', studentCode: 's1', grade: '3ro', level: 'Secundaria', user: { firstName: 'Ana', lastName: 'Paz' } }]),
            getPayments: () => of(PAGOS),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(PagosComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('muestra el nombre de cada pago y cuándo se pagó o venció, lo vencido primero', () => {
    const filas = [...abrir().querySelectorAll('.clip__body')].map((f) => f.textContent?.replace(/\s+/g, ' ').trim());
    expect(filas).toEqual([
      'Pensión Noviembre 2026Venció el 5 de noviembre de 2026',
      'Pensión Octubre 2026Pagado el 3 de octubre de 2026',
    ]);
  });

  it('no cuenta los pagos anulados como deuda', () => {
    const html = abrir();
    expect(html.querySelector('.metrics')?.textContent?.replace(/\s+/g, ' ')).toContain('S/ 0.00Por vencer');
    expect(html.textContent).not.toContain('Uniforme');
  });
});
