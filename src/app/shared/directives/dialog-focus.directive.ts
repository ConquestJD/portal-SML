import { AfterViewInit, Directive, ElementRef, HostListener, OnDestroy, inject } from '@angular/core';

const CONTROLS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Una ventana se usa con teclado: el foco entra al abrirla, no se escapa con Tab y vuelve a donde estaba al cerrarla. */
@Directive({ selector: '[appDialogFocus]' })
export class DialogFocusDirective implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly opener = document.activeElement as HTMLElement | null;

  ngAfterViewInit() {
    this.controls()[0]?.focus();
  }

  ngOnDestroy() {
    this.opener?.focus();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const list = this.controls();
    const edge = event.shiftKey ? list[0] : list[list.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? list[list.length - 1] : list[0])?.focus();
  }

  private controls(): HTMLElement[] {
    return Array.from(this.host.querySelectorAll<HTMLElement>(CONTROLS));
  }
}
