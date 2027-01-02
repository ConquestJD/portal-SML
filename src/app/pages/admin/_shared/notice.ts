import type { Notice } from './components/toast/admin-toast.component';

let waiting: Notice | null = null;

/** Deja un aviso para la pantalla a la que se va: «Se guardaron los datos de…». */
export function leaveNotice(notice: Notice): void {
  waiting = notice;
}

export function takeNotice(): Notice | null {
  const notice = waiting;
  waiting = null;
  return notice;
}
