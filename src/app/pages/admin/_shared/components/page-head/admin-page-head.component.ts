import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { goBackTo } from '../../go-back';
import { AdminAvatarComponent } from '../avatar/admin-avatar.component';
import { AdminIconComponent } from '../icon/admin-icon.component';

/**
 * Cabecera de las pantallas de administración: de dónde se viene, qué se está viendo y la acción principal.
 * El texto va dentro de la etiqueta; las acciones, con el atributo `headAction`. `headPortrait` cambia el retrato de una ficha.
 */
@Component({
  selector: 'admin-page-head',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AdminAvatarComponent, AdminIconComponent],
  template: `
    <header class="head" [class.head--person]="person()" [class.head--cover]="cover()">
      @if (cover()) {
        <!-- Laguna Uspaccocha, Santuario Nacional de Ampay (Abancay). Peter Stewart, dominio público -->
        <img class="head__photo" src="/images/login/laguna-uspaccocha-2200.webp" alt="" />
      }
      <div class="head__main">
        @if (person()) {
          <div class="head__portrait"><ng-content select="[headPortrait]"><admin-avatar [initials]="initials()" [photo]="photo()" /></ng-content></div>
        }
        <div class="head__text">
          @if (back(); as link) {
            <a class="head__back" [href]="location.prepareExternalUrl(link.path)" (click)="goBack($event, link.path)"><admin-icon name="back" />{{ link.label }}</a>
          }
          <h1>{{ heading() }}</h1>
          <p [hidden]="bare()"><ng-content /></p>
        </div>
        <div class="head__actions"><ng-content select="[headAction]" /></div>
      </div>
      <div class="head__tabs"><ng-content select="[headTabs]" /></div>
    </header>
  `,
  styles: [`
    :host { display: block; container: head / inline-size; }
    .head {
      position: relative;
      color: var(--sml-ink);
      font: 400 1rem/1.5 var(--sml-font);
    }
    .head__main {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.25rem 2rem;
      padding: 2.75rem var(--pad, 2.5rem) 1.75rem;
    }
    .head__text { min-width: 0; }
    .head__back {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      margin-bottom: 0.625rem;
      padding-block: 0.25rem;
      color: var(--sml-ink-soft);
      font-weight: 500;
      text-decoration: none;
    }
    .head__back admin-icon { width: 1.125rem; height: 1.125rem; }
    .head__back:hover { color: var(--sml-blue); text-decoration: underline; text-underline-offset: 0.25em; }
    .head__back:focus-visible { outline: 3px solid var(--sml-blue); outline-offset: 3px; border-radius: 2px; }
    h1 {
      margin: 0;
      color: var(--sml-blue);
      font: 500 2.75rem/1.1 var(--sml-font);
      letter-spacing: -0.03em;
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    p { min-height: 1.6875rem; margin: 0.5rem 0 0; color: var(--sml-ink-soft); font-size: 1.125rem; text-wrap: pretty; }
    p[hidden] { display: none; }
    .head__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .head__actions:empty, .head__tabs:empty { display: none; }

    /* Las pestañas descansan en la línea que separa el título del contenido */
    .head__tabs { margin-inline: var(--pad, 2.5rem); border-bottom: 1px solid var(--sml-line); }

    /* Ficha de una persona */
    .head__portrait { --avatar: 7rem; }
    .head--person .head__main { justify-content: flex-start; align-items: center; }
    .head--person .head__text { flex: 1 1 20rem; }
    .head--person .head__actions { align-self: flex-end; }

    /* Portada: la foto de la laguna, entera y sin nada escrito encima */
    .head--cover { background: var(--sml-mist); }
    .head--cover .head__main {
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      box-sizing: border-box;
      width: 54%;
      min-height: 18.5rem;
      padding-block: 2.5rem;
    }
    .head--cover .head__actions { width: 100%; }
    .head__photo { position: absolute; inset: 0 0 0 auto; width: 46%; height: 100%; object-fit: cover; object-position: 50% 30%; }

    @container head (max-width: 46rem) {
      .head__main { padding-block: 1.75rem 1.25rem; }
      h1 { font-size: 2.125rem; }
      p { font-size: 1rem; }
      .head__portrait { --avatar: 4.5rem; }
      .head--person .head__main { gap: 1rem; }
      .head--person .head__text { flex: 1 1 12rem; }
      .head__tabs { margin-inline: 0; }
      .head--cover .head__photo { position: static; display: block; width: 100%; height: 8.5rem; }
      .head--cover .head__main { width: auto; min-height: 0; padding-block: 1.5rem; }
    }
  `],
})
export class AdminPageHeadComponent {
  private readonly router = inject(Router);
  protected readonly location = inject(Location);

  readonly heading = input.required<string>();
  readonly back = input<{ label: string; path: string } | null>(null);
  readonly photo = input<string | null | undefined>(null);
  readonly initials = input('');
  /** Solo el título. Si no, se guarda sitio para la línea de debajo mientras cargan los datos. */
  readonly bare = input(false, { transform: booleanAttribute });

  /** Cabecera de una ficha, con el retrato junto al nombre. */
  readonly person = input(false, { transform: booleanAttribute });

  /** Portada del portal: la única cabecera con foto. */
  readonly cover = input(false, { transform: booleanAttribute });

  /** Si se llegó desde esa misma lista, se vuelve a ella tal como estaba, con sus filtros. */
  protected goBack(event: MouseEvent, path: string) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goBackTo(this.router, this.location, path);
  }
}
