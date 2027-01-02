import type { AcademicYearItem, CampusAttendanceDay, CampusGateStatus, ParentItem } from '../../../services/admin.service';
import { contactsOf } from '../_shared/contacts';
import { addDays, byGrade, dayKind, entriesOf, tally } from './ingreso-diario.data';

const row = (id: string, lastName: string, grade: string, status: CampusGateStatus, scannedAt: string | null = null) => ({
  id: `r${id}`, status, scannedAt,
  student: { id, studentCode: `s${id}`, firstName: 'Ana', lastName, fullName: `Ana ${lastName}`, grade, level: '' },
});

const day = (...roster: ReturnType<typeof row>[]) => ({ date: '2026-11-12', lateCutoff: '08:10', roster, records: [] }) as unknown as CampusAttendanceDay;
const year = { id: 'y', name: '2026', startDate: '2026-03-09T00:00:00Z', endDate: '2026-12-18T00:00:00Z' } as AcademicYearItem;

describe('Asistencia: ingreso del día', () => {
  const parents = [
    { id: 'p1', name: 'Rosa Soto', phone: '', relationship: 'Madre', children: [{ studentId: '1' }] },
    { id: 'p2', name: 'Luis Soto', phone: '999111222', relationship: 'Padre', children: [{ studentId: '1' }] },
  ] as unknown as ParentItem[];
  const entries = entriesOf(day(
    row('3', 'Zea', '1ro Secundaria', 'ABSENT'),
    row('2', 'Ñahui', '1ro Primaria', 'LATE', '2026-11-12T13:25:00Z'),
    row('1', 'Álvarez', '1ro Primaria', 'PRESENT', '2026-11-12T12:52:00Z'),
  ), contactsOf(parents));

  it('ordena por grado y apellido, con la hora de Lima', () => {
    expect(entries.map(entry => [entry.name.lastName, entry.time])).toEqual([['Álvarez', '07:52'], ['Ñahui', '08:25'], ['Zea', '']]);
  });

  it('entre dos apoderados propone al que tiene teléfono', () => {
    expect(entries[0].contact).toEqual({ name: 'Luis Soto', relationship: 'Padre', phone: '999111222' });
    expect(entries[1].contact).toBeNull();
  });

  it('las partes de cada grado suman su total', () => {
    expect(tally(entries)).toEqual({ total: 3, onTime: 1, late: 1, absent: 1 });
    expect(byGrade(entries).map(({ grade, total, absent }) => [grade, total, absent])).toEqual([['1ro Primaria', 2, 0], ['1ro Secundaria', 1, 1]]);
  });

  it('sin ningún ingreso explica por qué, en vez de marcar faltas', () => {
    const nobody = entriesOf(day(row('1', 'Álvarez', '1ro Primaria', 'ABSENT')), new Map());
    const today = '2026-12-31';
    expect(dayKind('2026-11-12', today, entries, year)).toBe('open');
    expect(dayKind('2026-11-12', today, [], year)).toBe('nobody');
    expect(dayKind('2026-11-14', today, nobody, year)).toBe('weekend');
    expect(dayKind('2026-02-10', today, nobody, year)).toBe('outside');
    expect(dayKind('2026-11-12', today, nobody, year)).toBe('unused');
    expect(dayKind('2026-11-12', '2026-11-12', nobody, year)).toBe('waiting');
  });

  it('pasa de un día a otro aunque cambie el mes o el año', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
