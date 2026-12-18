# Portal SML · Frontend

🇬🇧 [English](README.md) · 🇪🇸 Español

Plataforma privada del colegio **Santa María Laura** (Abancay, Perú). Cada usuario entra con su rol y ve su propio portal: **administración, profesores, padres y estudiantes**.

> Backend: API REST en NestJS, Prisma y PostgreSQL → [`sml-portal-api`](https://github.com/ConquestJD/sml-portal-api).

## Funcionalidades por rol

**Administración**
- Usuarios (estudiantes, padres, profesores) con alta, detalle y baja.
- Años académicos, grados y secciones, cursos y asignación docente.
- Ingreso diario y asistencia del campus.
- Comunicados, carnés de estudiantes y configuración (incluida la pensión).
- Dashboard con indicadores.

**Profesor**
- Cursos asignados, tareas, notas y asistencia por sección.
- Mensajería con padres por curso.

**Padre de familia**
- Notas, asistencia, tareas y materiales de sus hijos.
- Comunicados y mensajes con profesores; foto de perfil.

**Estudiante**
- Cursos, tareas y actividad.

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Angular 21 (standalone) + Angular SSR |
| Estilos | CSS / SCSS propios |
| Autenticación | JWT con interceptor HTTP (`core/interceptors`) |
| API | REST (NestJS + PostgreSQL) |
| Pruebas | Vitest |

## Estructura

```text
src/app/
├── core/interceptors/   # token JWT en cada petición
├── layouts/main-layout/ # sidebar + navbar según el rol
├── pages/
│   ├── admin/           # panel de administración
│   ├── profesor/        # portal del profesor
│   ├── padre/           # portal del padre
│   └── cursos, comunicados, dashboard, perfil, tareas…
├── services/            # clientes de la API
└── shared/              # componentes, datos y utilidades
```

## Desarrollo local

```bash
npm install
npm start          # http://localhost:4200
npm run build
```

La URL de la API se configura en `src/environments/environment.ts` (`apiUrl`).

---

Desarrollado por [Juan Diego Huamán](https://www.linkedin.com/in/juandiegohuaman/) · [NeoWeb](https://neoweb.website)
