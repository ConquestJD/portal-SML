import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/**
 * En celular las pestañas de un curso no entran todas y se deslizan de lado.
 * Esto deja siempre a la vista la pestaña elegida, también al entrar con un enlace directo.
 */
@Directive({ selector: '[appActiveTabInView]' })
export class ActiveTabInViewDirective implements AfterViewInit, OnDestroy {
  private readonly nav = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: MutationObserver;

  ngAfterViewInit() {
    this.show();
    this.observer = new MutationObserver(() => this.show());
    this.observer.observe(this.nav, { subtree: true, attributeFilter: ['aria-current'] });
  }

  ngOnDestroy() {
    this.observer?.disconnect();
  }

  private show() {
    const tab = this.nav.querySelector<HTMLElement>('[aria-current]');
    if (!tab) return;
    const gap = tab.getBoundingClientRect().left - this.nav.getBoundingClientRect().left;
    this.nav.scrollLeft += gap - (this.nav.clientWidth - tab.offsetWidth) / 2;
  }
}
