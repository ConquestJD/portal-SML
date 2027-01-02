import { TestBed } from '@angular/core/testing';
import { AdminService } from '../../services/admin.service';
import { SubjectCatalogService } from './subject-catalog.service';

describe('Catálogo de materias', () => {
  const catalog = () => {
    TestBed.configureTestingModule({ providers: [{ provide: AdminService, useValue: {} }] });
    return TestBed.inject(SubjectCatalogService);
  };

  it('conserva el nivel Inicial de lo guardado', () => {
    const service = catalog();
    service.hydrate([{ id: 'psicomotriz', name: 'Psicomotriz', codePrefix: 'PSI', color: '#003366', coverKey: 'general', levels: ['inicial'] }]);
    expect(service.forLevel('inicial').map(({ name }) => name)).toEqual(['Psicomotriz']);
    expect(service.forLevel('primaria')).toEqual([]);
  });

  it('sin nada guardado trae materias para los tres niveles', () => {
    const service = catalog();
    service.hydrate([]);
    expect(['inicial', 'primaria', 'secundaria'].every(level => service.forLevel(level).length > 0)).toBe(true);
  });
});
