# SML Portal · Frontend

🇬🇧 English · 🇪🇸 [Español](README.es.md)

Private platform for the **Santa María Laura** school (Abancay, Peru). Each user signs in with their role and gets their own portal: **administration, teachers, parents and students**.

> Backend: REST API built with NestJS, Prisma and PostgreSQL → [`sml-portal-api`](https://github.com/ConquestJD/sml-portal-api).

## Features by role

**Administration**
- Users (students, parents, teachers): create, view and deactivate.
- Academic years, grades and sections, courses and teacher assignments.
- Daily campus check-in and attendance.
- Announcements, student ID cards and settings (including tuition).
- Dashboard with key indicators.

**Teacher**
- Assigned courses, homework, grades and attendance by section.
- Messaging with parents per course.

**Parent**
- Their children's grades, attendance, homework and materials.
- Announcements, messages with teachers and profile photo.

**Student**
- Courses, homework and activity.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Angular 21 (standalone) + Angular SSR |
| Styles | Custom CSS / SCSS |
| Authentication | JWT attached by an HTTP interceptor (`core/interceptors`) |
| API | REST (NestJS + PostgreSQL) |
| Testing | Vitest |

## Project structure

```text
src/app/
├── core/interceptors/   # adds the JWT to every request
├── layouts/main-layout/ # sidebar + navbar per role
├── pages/
│   ├── admin/           # administration panel
│   ├── profesor/        # teacher portal
│   ├── padre/           # parent portal
│   └── cursos, comunicados, dashboard, perfil, tareas…
├── services/            # API clients
└── shared/              # components, data and utilities
```

## Local development

```bash
npm install
npm start          # http://localhost:4200
npm run build
```

The API URL is set in `src/environments/environment.ts` (`apiUrl`).

---

Built by [Juan Diego Huamán](https://www.linkedin.com/in/juandiegohuaman/) · [NeoWeb](https://neoweb.website)
