import type { User } from '../../services/auth.service';

/**
 * Dónde vive la sesión:
 *  - "Recordarme" marcado: localStorage, sobrevive al cierre del navegador.
 *  - Sin marcar: sessionStorage, solo dura lo que dura la pestaña.
 * Los tres valores van siempre juntos en el mismo sitio.
 */
const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';
const USER = 'currentUser';
const LEGACY_REMEMBER = 'rememberMe';

const available = () => typeof window !== 'undefined';

function activeStore(): Storage {
  return sessionStorage.getItem(ACCESS) || sessionStorage.getItem(REFRESH) ? sessionStorage : localStorage;
}

function wipe(store: Storage): void {
  for (const key of [ACCESS, REFRESH, USER]) store.removeItem(key);
}

/**
 * Versiones anteriores guardaban siempre el refresh token en localStorage.
 * Si la persona no pidió ser recordada, se mueve a la pestaña actual o se descarta.
 */
export function migrateLegacySession(): void {
  if (!available()) return;
  if (localStorage.getItem(LEGACY_REMEMBER) === 'false') {
    if (sessionStorage.getItem(ACCESS)) {
      for (const key of [REFRESH, USER]) {
        const value = localStorage.getItem(key);
        if (value) sessionStorage.setItem(key, value);
      }
    }
    wipe(localStorage);
  }
  localStorage.removeItem(LEGACY_REMEMBER);
}

export function getAccessToken(): string | null {
  return available() ? activeStore().getItem(ACCESS) : null;
}

export function getRefreshToken(): string | null {
  return available() ? activeStore().getItem(REFRESH) : null;
}

export function isRemembered(): boolean {
  return available() && activeStore() === localStorage && !!localStorage.getItem(REFRESH);
}

export function readUser(): User | null {
  if (!available()) return null;
  const raw = activeStore().getItem(USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

/** Abre una sesión nueva y borra cualquier resto de la anterior, sea de quien sea. */
export function saveSession(accessToken: string, refreshToken: string, user: User, remember: boolean): void {
  if (!available()) return;
  clearSession();
  const store = remember ? localStorage : sessionStorage;
  store.setItem(ACCESS, accessToken);
  store.setItem(REFRESH, refreshToken);
  store.setItem(USER, JSON.stringify(user));
}

/** Renueva los tokens sin cambiar dónde está guardada la sesión. */
export function updateTokens(accessToken: string, refreshToken: string): void {
  if (!available()) return;
  const store = activeStore();
  store.setItem(ACCESS, accessToken);
  store.setItem(REFRESH, refreshToken);
}

export function updateUser(user: User): void {
  if (available()) activeStore().setItem(USER, JSON.stringify(user));
}

export function clearSession(): void {
  if (!available()) return;
  wipe(sessionStorage);
  wipe(localStorage);
}
