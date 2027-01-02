import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ScheduleSlot } from '../../../../../services/admin.service';
import { SCHOOL_DAYS, dayPosition, hoursLabel, sortSlots, toMinutes } from '../../schedule';

/** `own`: el curso que se edita. `busy`: hora tomada por otro. `draft`: todavía sin agregar. `clash`: se cruza. */
export type WeekTone = 'own' | 'busy' | 'away' | 'draft' | 'clash';

export interface WeekBlock extends ScheduleSlot {
  title: string;
  note?: string;
  tone?: WeekTone;
  /** Color de fondo, ya oscuro para llevar texto blanco. */
  color?: string;
  link?: string[];
}

const DEFAULT_HOURS = { from: 8, to: 14 };

/** Pone lado a lado las clases que comparten hora. */
export function placeBlocks(blocks: readonly WeekBlock[]) {
  const lanes: string[] = [];
  const placed = sortSlots(blocks).map(block => {
    let lane = lanes.findIndex(end => end <= block.startTime);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = block.endTime;
    return { block, lane };
  });
  return placed.map(({ block, lane }) => {
    const crowded = placed.some(other => other.lane !== lane && other.block.startTime < block.endTime && other.block.endTime > block.startTime);
    return { block, lane: crowded ? lane : 0, lanes: crowded ? lanes.length : 1 };
  });
}

/** Horario de una semana: cada clase en su día y a su hora. En pantallas angostas, una lista por día. */
@Component({
  selector: 'admin-week',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="week" [style.--days]="days().length" [style.--hours]="hours().to - hours().from">
      <ol class="ruler" aria-hidden="true">
        @for (hour of marks(); track hour) { <li>{{ hour }}</li> }
      </ol>
      @for (day of days(); track day.name) {
        <section [class.free]="!day.placed.length">
          <h3>{{ day.name }}</h3>
          <ol class="day">
            @for (item of day.placed; track $index) {
              @let block = item.block;
              <li [class]="'block ' + (block.tone ?? 'plain')" [style.--color]="block.color"
                  [style.--start]="start(block)" [style.--length]="length(block)" [style.--lane]="item.lane" [style.--lanes]="item.lanes">
                @if (block.link) {
                  <a [routerLink]="block.link"><ng-container [ngTemplateOutlet]="text" [ngTemplateOutletContext]="{ $implicit: block }" /></a>
                } @else {
                  <div><ng-container [ngTemplateOutlet]="text" [ngTemplateOutletContext]="{ $implicit: block }" /></div>
                }
              </li>
            }
          </ol>
        </section>
      }
    </div>
    <ng-template #text let-block><b>{{ block.title }}</b><time>{{ hoursLabel(block) }}</time>@if (block.note) {<span>{{ block.note }}</span>}</ng-template>
  `,
  styles: `
    :host { display: block; container: week / inline-size; font: 400 0.9375rem/1.3 var(--sml-font); }
    ol { margin: 0; padding: 0; list-style: none; }
    .week { --hour: 5.25rem; display: grid; grid-template-columns: 3.25rem repeat(var(--days), minmax(0, 1fr)); }
    h3 { margin: 0; padding: 0.625rem 0.5rem; background: var(--sml-mist); color: var(--sml-blue); font: 600 1rem/1.3 var(--sml-font); text-align: center; }
    section:first-of-type h3 { border-top-left-radius: 6px; }
    section:last-of-type h3 { border-top-right-radius: 6px; }
    .ruler { padding-top: 2.5625rem; color: var(--sml-ink-soft); font-size: 0.875rem; font-variant-numeric: tabular-nums; }
    .ruler li { height: var(--hour); translate: 0 -0.5rem; }
    .ruler li:last-child { height: 0; }
    .day {
      position: relative;
      height: calc(var(--hours) * var(--hour));
      border-right: 1px solid var(--sml-line);
      background: linear-gradient(var(--sml-line) 1px, transparent 1px) 0 0 / 100% var(--hour);
      box-shadow: inset 0 -1px var(--sml-line);
    }
    section:first-of-type .day { border-left: 1px solid var(--sml-line); }
    .block {
      container-type: size;
      position: absolute;
      top: calc(var(--start) * var(--hour) + 2px);
      left: calc(100% / var(--lanes) * var(--lane) + 3px);
      width: calc(100% / var(--lanes) - 6px);
      height: calc(var(--length) * var(--hour) - 3px);
      min-height: 1.5rem;
    }
    .block > * {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 0.0625rem;
      height: 100%;
      padding: 0.4375rem 0.625rem;
      overflow: hidden;
      border-left: 4px solid var(--color, var(--sml-blue));
      border-radius: 4px;
      background: color-mix(in srgb, var(--color, var(--sml-blue)) 11%, #fff);
      color: var(--sml-ink);
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    .block :is(b, time, span) { flex: none; }
    b { display: -webkit-box; overflow: hidden; font-weight: 600; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    time { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .block span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    a:hover b { text-decoration: underline; text-underline-offset: 0.2em; }
    a:focus-visible { outline: 3px solid var(--sml-blue); outline-offset: 2px; }
    .busy > *, .away > * { border-left: 0; background: #e6ecf3; }
    .away > * { background: #fff; box-shadow: inset 0 0 0 1px var(--sml-line-control); }
    .draft > * { border-left: 0; background: #fff; color: var(--sml-blue); outline: 2px dashed var(--sml-blue); outline-offset: -2px; }
    .clash > * { border-left: 0; background: var(--sml-red-wash); color: var(--sml-red); outline: 2px solid var(--sml-red); outline-offset: -2px; }
    .draft, .clash { z-index: 1; }

    /* Una clase corta solo tiene sitio para el nombre y la hora */
    @container (max-height: 5rem) { .block > * { padding-block: 0.1875rem; font-size: 0.875rem; line-height: 1.2; } .block span { display: none; } }
    @container (max-height: 3.5rem) { .block b { -webkit-line-clamp: 1; } }
    @container (max-height: 2.375rem) { .block > * { justify-content: center; padding-block: 0; } .block time { display: none; } }

    /* Dos clases a la misma hora: la hora ya la dice la regla del costado */
    @container (max-width: 5.5rem) { .block time { position: absolute; clip-path: inset(50%); } .block b { -webkit-line-clamp: 3; } }

    @container week (max-width: 46rem) { .block { font-size: 0.875rem; } .block > * { padding-inline: 0.5rem; } }

    @container week (max-width: 36rem) {
      .week { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
      .ruler, .free { display: none; }
      h3, section:first-of-type h3, section:last-of-type h3 { padding: 0 0 0.375rem; border-radius: 0; background: none; color: var(--sml-ink); text-align: left; }
      .day, section:first-of-type .day { display: grid; gap: 0.375rem; height: auto; border: 0; background: none; box-shadow: none; }
      .block { font-size: 1rem; container-type: normal; position: static; width: auto; height: auto; }
      .block > * { flex-flow: row wrap; justify-content: space-between; gap: 0 1rem; height: auto; padding: 0.625rem 0.875rem; }
      .block b { flex: 1 1 60%; }
      .block span { flex: 0 0 100%; white-space: normal; }
    }
  `,
})
export class AdminWeekComponent {
  readonly blocks = input.required<readonly WeekBlock[]>();
  protected readonly hoursLabel = hoursLabel;

  /** De lunes a viernes, y el sábado solo si tiene clases. */
  protected readonly days = computed(() => {
    const names = new Map<number, string>(SCHOOL_DAYS.slice(0, 5).map((name, i) => [i, name]));
    for (const { day } of this.blocks()) if (!names.has(dayPosition(day))) names.set(dayPosition(day), day);
    return [...names].sort((a, b) => a[0] - b[0]).map(([position, name]) => ({
      name, placed: placeBlocks(this.blocks().filter(block => dayPosition(block.day) === position)),
    }));
  });

  /** Solo las horas con clases: un horario de mañana no arrastra la tarde vacía. */
  protected readonly hours = computed(() => {
    const blocks = this.blocks();
    if (!blocks.length) return DEFAULT_HOURS;
    const from = Math.floor(Math.min(...blocks.map(block => toMinutes(block.startTime))) / 60);
    return { from, to: Math.max(from + 4, Math.ceil(Math.max(...blocks.map(block => toMinutes(block.endTime))) / 60)) };
  });
  protected readonly marks = computed(() => {
    const { from, to } = this.hours();
    return Array.from({ length: to - from + 1 }, (_, i) => `${String(from + i).padStart(2, '0')}:00`);
  });

  protected start(block: WeekBlock): number {
    return toMinutes(block.startTime) / 60 - this.hours().from;
  }

  protected length(block: WeekBlock): number {
    return (toMinutes(block.endTime) - toMinutes(block.startTime)) / 60;
  }
}
