import { Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NavBadgesService } from '../../../services/nav-badges.service';
import type { NavGroup, NavItem } from '../navbar/nav-item';
import { SIDEBAR_GLYPHS } from './sidebar-glyphs';

/**
 * Menú de todos los roles: una línea de opciones en la computadora, un panel lateral en tableta y celular.
 * Solo dibuja y avisa: si está abierto y la sesión los lleva NavbarComponent.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
  host: { '(document:click)': 'closeAccountFrom($event)' },
})
export class SidebarComponent {
  groups = input.required<NavGroup[]>();
  /** Perfil y configuración: se abren desde el botón del usuario. */
  accountItems = input<NavItem[]>([]);
  homeRoute = input.required<string>();
  userName = input.required<string>();
  roleLabel = input.required<string>();
  initials = input.required<string>();
  photo = input<string | null | undefined>();

  /** Tableta y celular: el menú es un panel que se abre desde la barra superior. */
  mobile = input(false);
  open = input(false);

  toggled = output<void>();
  closed = output<void>();
  signedOut = output<void>();

  protected readonly glyphs = SIDEBAR_GLYPHS;
  protected readonly badges = inject(NavBadgesService);

  /** Con el panel cerrado, el botón del menú avisa cuántos pendientes hay dentro. */
  protected readonly pendingTotal = computed(() =>
    this.groups()
      .flatMap(group => group.items)
      .reduce((total, item) => total + this.badges.badgeForPath(item.path), 0),
  );

  protected readonly accountOpen = signal(false);

  private readonly account = viewChild.required<ElementRef<HTMLElement>>('account');
  private readonly accountButton = viewChild.required<ElementRef<HTMLButtonElement>>('accountButton');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private wasOpen = false;

  constructor() {
    // Al abrir el panel el teclado entra en él; al cerrarlo vuelve al botón que lo abrió.
    afterRenderEffect(() => {
      const open = this.open();
      if (open === this.wasOpen) return;
      this.wasOpen = open;
      (open ? this.closeButton() : this.menuButton())?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** Escape cierra primero lo de la cuenta; en el celular, una segunda vez cierra el menú. */
  protected escapeAccount(event: Event) {
    if (!this.accountOpen()) return;
    event.stopPropagation();
    this.accountOpen.set(false);
    this.accountButton().nativeElement.focus();
  }

  /** Se cierra al pulsar fuera o cuando el teclado sale de la cuenta. */
  protected closeAccountFrom(event: Event) {
    const next = event instanceof FocusEvent ? event.relatedTarget : event.target;
    if (!next || this.account().nativeElement.contains(next as Node)) return;
    this.accountOpen.set(false);
  }

  /** Con el panel abierto, Tab da la vuelta dentro de él y no pasa a la página tapada. */
  protected keepFocusInside(event: Event) {
    if (!this.open()) return;
    const stops = [...this.panel().nativeElement.querySelectorAll<HTMLElement>('a, button')].filter(
      stop => !stop.closest('[hidden]'),
    );
    const backwards = (event as KeyboardEvent).shiftKey;
    const edge = backwards ? stops[0] : stops[stops.length - 1];
    if (event.target !== edge) return;
    event.preventDefault();
    (backwards ? stops[stops.length - 1] : stops[0]).focus();
  }
}
