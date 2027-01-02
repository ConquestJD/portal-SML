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
    <header class="head" [class.head--person]="person()">
      <div class="head__main">
        <div class="head__text">
          @if (back(); as link) {
            <a class="head__back" [href]="location.prepareExternalUrl(link.path)" (click)="goBack($event, link.path)"><admin-icon name="back" />{{ link.label }}</a>
          }
          <h1>{{ heading() }}</h1>
          <p [hidden]="bare()"><ng-content /></p>
        </div>
        <div class="head__actions"><ng-content select="[headAction]" /></div>
      </div>
      @if (person()) {
        <div class="head__ribbon">
          <div class="head__portrait"><ng-content select="[headPortrait]"><admin-avatar [initials]="initials()" [photo]="photo()" /></ng-content></div>
        </div>
      } @else if (ribbon()) {
        <div class="head__ribbon"></div>
      }
      <div class="head__tabs"><ng-content select="[headTabs]" /></div>
    </header>
  `,
  styles: [`
    :host { display: block; container: head / inline-size; }
    .head {
      position: relative;
      overflow-x: clip;
      background: var(--sml-blue-night);
      color: #fff;
      font: 400 1rem/1.5 var(--sml-font);
    }
    /* La laguna del login, con su luz. El azul solo cubre el lado del texto y el pie, donde van las pestañas */
    .head::before {
      content: '';
      position: absolute;
      inset: 0;
      background:
        linear-gradient(90deg, rgb(0 24 47 / 0.94), rgb(0 24 47 / 0.72) var(--veil, 32%), rgb(0 24 47 / 0.12) calc(var(--veil, 32%) + 36%), rgb(0 24 47 / 0.05)),
        linear-gradient(transparent 45%, rgb(0 24 47 / 0.55)),
        var(--photo, url('/images/login/laguna-uspaccocha-1200.webp')) var(--head-crop, 50% 22%) / cover;
    }
    @container head (min-width: 76rem) {
      .head { --photo: url('/images/login/laguna-uspaccocha-2200.webp'); }
    }
    /* Con menos ancho el título ocupa más parte de la foto */
    @container head (max-width: 64rem) {
      .head { --veil: 58%; }
    }
    .head > * { position: relative; }
    .head__main {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      align-content: flex-end;
      gap: 1.25rem 2rem;
      box-sizing: border-box;
      min-height: var(--head-min, 0);
      padding: 2.75rem var(--pad, 2.5rem) 2.25rem;
    }
    .head__text { position: relative; min-width: 0; }
    /* Sombra que sigue al texto: un nombre largo llega a la parte clara de la foto */
    .head__text::before {
      content: '';
      position: absolute;
      inset: -0.5rem -1.5rem;
      background: rgb(0 24 47 / 0.6);
      filter: blur(1.5rem);
    }
    .head__text > * { position: relative; }
    .head__back {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
      padding-block: 0.25rem;
      color: #fff;
      font-weight: 500;
      text-decoration: none;
    }
    .head__back:hover { text-decoration: underline; text-underline-offset: 0.25em; }
    .head__back:focus-visible { outline: 3px solid #fff; outline-offset: 3px; border-radius: 2px; }
    h1 {
      margin: 0 0 0.375rem;
      color: #fff;
      font: var(--sml-title-weight) 3.25rem/1.05 var(--sml-font);
      letter-spacing: var(--sml-title-spacing);
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    p { min-height: 1.6875rem; margin: 0; font-size: 1.125rem; text-wrap: pretty; }
    p[hidden] { display: none; }
    .head__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .head__actions:empty, .head__tabs:empty { display: none; }

    /* Ficha de una persona: su retrato sobre la cinta del escudo */
    .head--person .head__main { min-height: 15rem; padding-left: calc(var(--pad, 2.5rem) + 12rem); padding-bottom: 1.5rem; }
    .head--person .head__text { align-self: flex-end; }
    /* Lo que se despliega desde la cabecera, como un buscador, pasa por encima de la cinta */
    .head:not(.head--person) .head__main { z-index: 2; }
    .head__ribbon { z-index: 1; height: 0.875rem; border-block: 0.1875rem solid var(--sml-red-crest); background: var(--sml-blue-crest); }
    .head__portrait {
      --avatar: 10rem;
      position: absolute;
      bottom: -1.625rem;
      left: var(--pad, 2.5rem);
      border-radius: 50%;
      box-shadow: 0 0 0 5px #fff, 0 16px 32px -8px rgb(0 24 47 / 0.55);
    }
    /* El texto de la primera pestaña empieza donde empieza el nombre */
    .head--person .head__tabs { padding-left: calc(var(--pad, 2.5rem) + 12rem - 1.125rem); background: var(--sml-paper); box-shadow: var(--sml-shadow-sheet); }
    @container head (max-width: 46rem) {
      .head__main { padding-block: 1.75rem 1.5rem; }
      h1 { font-size: 2.375rem; }
      p { font-size: 1rem; }
      .head--person .head__main { min-height: 0; padding-left: var(--pad); padding-bottom: 5.25rem; }
      .head--person .head__text { align-self: auto; }
      .head__portrait { --avatar: 6.5rem; bottom: -1.5rem; }
      .head--person .head__tabs { padding: 2rem 0.625rem 0; }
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
  readonly bare = input(false);

  /** Cabecera de una ficha, con el retrato sobre la cinta del colegio. */
  readonly person = input(false, { transform: booleanAttribute });

  /** Cierra la cabecera con la cinta del escudo, sin retrato. */
  readonly ribbon = input(false, { transform: booleanAttribute });

  /** Si se llegó desde esa misma lista, se vuelve a ella tal como estaba, con sus filtros. */
  protected goBack(event: MouseEvent, path: string) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goBackTo(this.router, this.location, path);
  }
}
