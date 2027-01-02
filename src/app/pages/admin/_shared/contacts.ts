import type { ParentItem } from '../../../services/admin.service';
import { fullName, personName } from './format';

/** A quién llamar por un alumno. */
export interface Contact {
  name: string;
  relationship: string;
  phone: string;
}

type Child = { studentId?: string; student?: { id?: string } };

/** El apoderado de cada alumno, por el id del alumno. */
export function contactsOf(parents: readonly ParentItem[]): Map<string, Contact> {
  const contacts = new Map<string, Contact>();
  for (const parent of parents) {
    const linked = (parent as { children?: unknown }).children;
    const contact = {
      name: fullName(personName(parent)),
      relationship: parent.relationship?.trim() || 'Apoderado',
      phone: (parent.phone ?? parent.user?.phone ?? '').trim(),
    };
    for (const child of (Array.isArray(linked) ? linked : []) as Child[]) {
      const id = child.studentId ?? child.student?.id ?? '';
      // Con dos apoderados se muestra al que se puede llamar.
      if (!contacts.has(id) || (!contacts.get(id)!.phone && contact.phone)) contacts.set(id, contact);
    }
  }
  return contacts;
}
