import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  clearSession,
  getAccessToken,
  isRemembered,
  migrateLegacySession,
  readUser,
  saveSession,
  updateUser,
} from '../core/auth/session-storage';

export type UserRole = 'estudiante' | 'profesor' | 'admin' | 'padre';

export interface ApiUser {
  id: string;
  username?: string;
  email: string;
  firstName: string;
  lastName: string;
  role: { name: string; permissions?: { permission: { action: string } }[] };
  status: string;
  avatarUrl?: string | null;
  mustChangePassword?: boolean;
}

export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  photo?: string | null;
  /** Sigue con la contraseña inicial (o una temporal) y debe elegir otra antes de entrar. */
  mustChangePassword?: boolean;
}

interface LoginResponse {
  success: boolean;
  data: {
    accessToken: string;
    refreshToken: string;
    user: ApiUser;
  };
}

interface MeResponse {
  success: boolean;
  data: ApiUser;
}

function mapRole(apiRole: string): UserRole {
  switch (apiRole.toUpperCase()) {
    case 'STUDENT': return 'estudiante';
    case 'TEACHER': return 'profesor';
    case 'ADMIN':   return 'admin';
    case 'PARENT':  return 'padre';
    default:        return 'estudiante';
  }
}

function mapApiUser(apiUser: ApiUser): User {
  return {
    id: apiUser.id,
    username: apiUser.username ?? apiUser.email,
    email: apiUser.email,
    firstName: apiUser.firstName,
    lastName: apiUser.lastName,
    name: `${apiUser.firstName} ${apiUser.lastName}`,
    role: mapRole(apiUser.role.name),
    photo: apiUser.avatarUrl,
    mustChangePassword: apiUser.mustChangePassword === true,
  };
}

const HOME_BY_ROLE: Record<UserRole, string> = {
  estudiante: '/dashboard',
  profesor: '/profesor/dashboard',
  admin: '/admin/dashboard',
  padre: '/padre/dashboard',
};

export const CHANGE_PASSWORD_URL = '/cambiar-contrasena';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly baseUrl = environment.apiUrl;

  private currentUser = signal<User | null>(null);
  private isAuthenticated = signal(false);

  user = computed(() => this.currentUser());
  authenticated = computed(() => this.isAuthenticated());
  userRole = computed(() => this.currentUser()?.role ?? null);

  constructor(private http: HttpClient, private router: Router) {
    if (typeof window !== 'undefined') {
      this.restoreSession();
    }
  }

  login(identifier: string, password: string, rememberMe = false): Observable<LoginResponse> {
    return this.authenticate(identifier, password, rememberMe).pipe(
      tap(() => void this.router.navigateByUrl(this.homeUrl())),
    );
  }

  /** Pantalla de inicio que le toca al usuario actual. */
  homeUrl(): string {
    const user = this.currentUser();
    if (!user) return '/login';
    return user.mustChangePassword ? CHANGE_PASSWORD_URL : HOME_BY_ROLE[user.role];
  }

  private authenticate(identifier: string, password: string, rememberMe: boolean): Observable<LoginResponse> {
    // Contrato API (FRONTEND.md): { email, password } o usuario sin @ con { username, password }.
    // No mezclar ambos campos: algunos backends validan email XOR username y rechazan login.
    const id = identifier.trim();
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id);
    const body = looksLikeEmail
      ? ({ email: id, password } as Record<string, string>)
      : ({ username: id, password } as Record<string, string>);
    return this.http.post<LoginResponse>(`${this.baseUrl}/auth/login`, body).pipe(
      tap(res => {
        const { accessToken, refreshToken, user } = res.data;
        const mapped = mapApiUser(user);
        saveSession(accessToken, refreshToken, mapped, rememberMe);
        this.currentUser.set(mapped);
        this.isAuthenticated.set(true);
      })
    );
  }

  logout(): void {
    const token = this.getAccessToken();
    if (token) {
      this.http.post(`${this.baseUrl}/auth/logout`, {}).subscribe({ error: () => {} });
    }
    this.expireSession();
  }

  /** Borra la sesión de este navegador y vuelve al login. */
  expireSession(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  getMe(): Observable<MeResponse> {
    return this.http.get<MeResponse>(`${this.baseUrl}/auth/me`).pipe(
      tap(res => {
        const mapped = mapApiUser(res.data);
        this.currentUser.set(mapped);
        this.isAuthenticated.set(true);
        updateUser(mapped);
      })
    );
  }

  /**
   * Cambia la contraseña y vuelve a autenticar en silencio: el backend anula el refresh token
   * al cambiarla y, sin esto, la sesión se cortaría a los pocos minutos.
   */
  changePassword(currentPassword: string, newPassword: string): Observable<unknown> {
    const remember = isRemembered();
    return this.http.post(`${this.baseUrl}/auth/change-password`, { currentPassword, newPassword }).pipe(
      tap(() => {
        const user = this.currentUser();
        if (!user) return;
        const updated = { ...user, mustChangePassword: false };
        this.currentUser.set(updated);
        updateUser(updated);
      }),
      switchMap((res) => {
        const user = this.currentUser();
        if (!user) return of(res);
        return this.authenticate(user.username, newPassword, remember).pipe(
          map(() => res),
          catchError(() => of(res)),
        );
      }),
    );
  }

  uploadPhoto(file: File): Observable<{ avatarUrl: string }> {
    const fd = new FormData();
    fd.append('photo', file);
    return this.http
      .post<{ success: boolean; data: { avatarUrl: string } }>(`${this.baseUrl}/auth/profile/photo`, fd)
      .pipe(
        tap((res) => this.setPhoto(res.data?.avatarUrl)),
        map((res) => res.data),
      );
  }

  setPhoto(url?: string | null): void {
    if (!url) return;
    const current = this.currentUser();
    if (!current) return;
    const updated = { ...current, photo: url };
    this.currentUser.set(updated);
    updateUser(updated);
  }

  forgotPassword(identifier: string): Observable<unknown> {
    const id = identifier.trim();
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id);
    const body = looksLikeEmail
      ? { email: id }
      : ({ username: id } as Record<string, string>);
    return this.http.post(`${this.baseUrl}/auth/forgot-password`, body);
  }

  getAccessToken(): string | null {
    return getAccessToken();
  }

  hasRole(role: UserRole): boolean {
    return this.currentUser()?.role === role;
  }

  isLoggedIn(): boolean {
    return this.isAuthenticated();
  }

  private clearSession(): void {
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    clearSession();
  }

  private restoreSession(): void {
    migrateLegacySession();
    const user = readUser();
    if (user && getAccessToken()) {
      this.currentUser.set(user);
      this.isAuthenticated.set(true);
    } else {
      clearSession();
    }
  }
}
