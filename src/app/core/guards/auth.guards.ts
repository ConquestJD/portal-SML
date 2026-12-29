import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { AuthService, UserRole } from '../../services/auth.service';

const ROLE_BY_PREFIX: Record<string, UserRole> = {
  admin: 'admin',
  profesor: 'profesor',
  padre: 'padre',
};

/** Las rutas sin prefijo de rol son las del estudiante. */
export function roleForPath(path: string): UserRole {
  return ROLE_BY_PREFIX[path.split('/')[0]] ?? 'estudiante';
}

/** Exige haber iniciado sesión. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() || inject(Router).createUrlTree(['/login']);
};

/**
 * Exige el rol de la sección y que la contraseña inicial ya se haya cambiado.
 * Solo evita mostrar pantallas ajenas: quien protege los datos es la API.
 */
export const roleGuard: CanActivateChildFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.createUrlTree(['/login']);
  if (user.mustChangePassword) return router.parseUrl(auth.homeUrl());
  return user.role === roleForPath(route.routeConfig?.path ?? '') || router.parseUrl(auth.homeUrl());
};

/** Quien ya tiene sesión no vuelve a ver el login. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return !auth.isLoggedIn() || inject(Router).parseUrl(auth.homeUrl());
};
