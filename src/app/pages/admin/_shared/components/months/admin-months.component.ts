import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input } from '@angular/core';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const FIRST = 2; // Las pensiones van de marzo a diciembre.

/** "Marzo 2026" en meses contados desde el año 0, para comparar dos meses entre sí. */
function monthNumber(label: string): number {
  const [month, year] = label.toLowerCase().split(' ');
  return Number(year) * 12 + MONTHS.indexOf(month);
}

/** Las diez pensiones del año de un vistazo: sin deuda, en retraso o todavía por vencer. */
@Component({
  selector: 'admin-months',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'summary()', '[class.large]': 'large()' },
  template: `
    @for (month of months(); track month.name) {
      <span [class]="month.state" [title]="month.title">{{ large() ? month.short : '' }}</span>
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: repeat(10, 1fr); gap: 3px; max-width: 9.5rem; }
    span { height: 0.5rem; border-radius: 2px; background: #9dbad7; }
    .late { background: var(--sml-red); }
    .next { background: #e3eaf2; }
    :host(.large) { gap: 4px; max-width: none; }
    :host(.large) span {
      display: grid;
      place-items: center;
      height: 2.25rem;
      border-radius: 4px;
      background: #cfdff0;
      color: var(--sml-blue);
      font: 600 0.8125rem/1 var(--sml-font);
    }
    :host(.large) .late { background: var(--sml-red); color: #fff; }
    :host(.large) .next { background: #f1f4f8; color: var(--sml-ink-soft); }
  `,
})
export class AdminMonthsComponent {
  /** Meses en retraso, como los da el servidor: "Marzo 2026". */
  readonly overdue = input<readonly string[]>([]);
  /** Mes actual: "Diciembre 2026". */
  readonly current = input('');
  readonly year = input('');
  readonly large = input(false, { transform: booleanAttribute });

  protected readonly months = computed(() => {
    const late = new Set(this.overdue().map(monthNumber));
    const now = monthNumber(this.current());
    return MONTHS.slice(FIRST).map(name => {
      const number = monthNumber(`${name} ${this.year()}`);
      const state = late.has(number) ? 'late' : number > now ? 'next' : 'clear';
      return { name, short: name.charAt(0).toUpperCase(), state, title: `${name}: ${STATES[state]}` };
    });
  });

  protected readonly summary = computed(() => {
    const late = this.months().filter(month => month.state === 'late').map(month => month.name);
    return late.length ? `Pensiones en retraso: ${late.join(', ')}` : 'Pensiones sin retraso';
  });
}

const STATES = { late: 'en retraso', next: 'por vencer', clear: 'sin deuda' };
