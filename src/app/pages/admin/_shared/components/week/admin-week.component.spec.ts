import { placeBlocks } from './admin-week.component';

const block = (startTime: string, endTime: string) => ({ day: 'Lunes', startTime, endTime, title: startTime });

describe('Clases de un día en el horario', () => {
  it('las que comparten hora van lado a lado y las demás ocupan todo el ancho', () => {
    const placed = placeBlocks([block('10:00', '11:00'), block('08:00', '09:30'), block('09:00', '10:00')]);
    expect(placed.map(p => [p.block.startTime, p.lane, p.lanes])).toEqual([['08:00', 0, 2], ['09:00', 1, 2], ['10:00', 0, 1]]);
  });

  it('dos clases seguidas no se reparten el ancho', () => {
    expect(placeBlocks([block('08:00', '09:00'), block('09:00', '10:00')]).every(p => p.lanes === 1)).toBe(true);
  });
});
