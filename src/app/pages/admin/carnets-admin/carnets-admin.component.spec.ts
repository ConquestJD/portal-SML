import type { CampusAttendanceDay, EnrollmentItem } from '../../../services/admin.service';
import { holdersOf } from './carnets-admin.component';

const enrollment = (id: string, lastName: string, grade: string, section: string, status = 'ACTIVE', account = 'ACTIVE') => ({
  id: `e${id}`, status, academicYear: { id: 'y', name: '2026' }, section: { id: grade + section, name: section, grade },
  student: { id, studentCode: `s${id}`, status: account, user: { firstName: 'Ana', lastName } },
}) as EnrollmentItem;

const day = { roster: [{ student: { id: '1', photoUrl: 'https://fotos.test/1.jpg' } }], records: [] } as unknown as CampusAttendanceDay;

describe('Carnets: a quién se le hace', () => {
  it('no hace carnet a quien se retiró o tiene la cuenta suspendida', () => {
    const holders = holdersOf([
      enrollment('1', 'Soto', '1ro Primaria', 'A'),
      enrollment('2', 'Paz', '1ro Primaria', 'A', 'WITHDRAWN'),
      enrollment('3', 'Ríos', '1ro Primaria', 'A', 'ACTIVE', 'SUSPENDED'),
    ], day, '2026');
    expect(holders.map(holder => holder.lastName)).toEqual(['Soto']);
    expect(holders[0]).toMatchObject({ code: 's1', year: '2026', photo: 'https://fotos.test/1.jpg' });
  });

  it('ordena por grado y apellido, sin separar por la sección que guarda el servidor', () => {
    const holders = holdersOf([
      enrollment('1', 'Soto', '2do Primaria', 'A'), enrollment('2', 'Paz', '2do Primaria', 'B'), enrollment('3', 'Ríos', '1ro Primaria', 'A'),
    ], day, '2026');
    expect(holders.map(({ lastName }) => lastName)).toEqual(['Ríos', 'Paz', 'Soto']);
    expect(JSON.stringify(holders)).not.toContain('section');
  });
});
