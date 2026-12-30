import { Component, signal, computed, effect, HostListener, OnInit, OnDestroy } from '@angular/core';
import { RouterLink, Router, NavigationEnd } from '@angular/router';
import { AuthService, UserRole } from '../../../services/auth.service';
import { NavBadgesService } from '../../../services/nav-badges.service';
import { filter, Subscription } from 'rxjs';
import { isTeacherCourseWorkspaceUrl } from '../../../layouts/teacher-course-workspace';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { SIDEBAR_GLYPHS } from '../sidebar/sidebar-glyphs';
import type { NavGroup } from './nav-item';

// Los iconos son los de sidebar-glyphs.ts
const NAV_ITEMS_BY_ROLE: Record<UserRole, NavGroup[]> = {
  estudiante: [
    {
      label: 'Principal',
      items: [
        { label: 'Dashboard', icon: 'house', path: '/dashboard', exact: true },
        { label: 'Actividad', icon: 'history', path: '/actividad', exact: false }
      ]
    },
    {
      label: 'Académico',
      items: [
        { label: 'Cursos', icon: 'book-open', path: '/cursos', exact: false }
      ]
    },
    {
      label: 'Comunicación',
      items: [
        { label: 'Comunicados', icon: 'megaphone', path: '/comunicados', exact: false }
      ]
    },
    {
      label: 'Cuenta',
      items: [
        { label: 'Perfil', icon: 'circle-user', path: '/perfil', exact: false },
        { label: 'Configuración', icon: 'settings', path: '/configuracion', exact: false }
      ]
    }
  ],
  profesor: [
    {
      label: 'Principal',
      items: [
        { label: 'Dashboard', icon: 'house', path: '/profesor/dashboard', exact: true },
        { label: 'Actividad', icon: 'history', path: '/profesor/actividad', exact: false }
      ]
    },
    {
      label: 'Académico',
      items: [
        { label: 'Cursos', icon: 'book-open', path: '/profesor/cursos', exact: false }
      ]
    },
    {
      label: 'Comunicación',
      items: [
        { label: 'Comunicados', icon: 'megaphone', path: '/profesor/comunicados', exact: false },
        { label: 'Mensajería', icon: 'mail', path: '/profesor/mensajeria', exact: false }
      ]
    },
    {
      label: 'Cuenta',
      items: [
        { label: 'Perfil', icon: 'circle-user', path: '/profesor/perfil', exact: false },
        { label: 'Configuración', icon: 'settings', path: '/profesor/configuracion', exact: false }
      ]
    }
  ],
  admin: [
    {
      label: 'Principal',
      items: [
        { label: 'Dashboard', icon: 'house', path: '/admin/dashboard', exact: true }
      ]
    },
    {
      label: 'Personas',
      items: [
        { label: 'Estudiantes', icon: 'graduation-cap', path: '/admin/estudiantes', exact: false },
        { label: 'Profesores', icon: 'presentation', path: '/admin/profesores', exact: false },
        { label: 'Padres', icon: 'users', path: '/admin/padres', exact: false },
        { label: 'Administradores', icon: 'shield-check', path: '/admin/administradores', exact: false }
      ]
    },
    {
      label: 'Académico',
      items: [
        { label: 'Cursos', icon: 'book-open', path: '/admin/cursos', exact: false },
        { label: 'Reportes', icon: 'chart-column', path: '/admin/reportes', exact: false }
      ]
    },
    {
      label: 'Ingreso',
      items: [
        { label: 'Carnets', icon: 'id-card', path: '/admin/carnets', exact: false },
        { label: 'Asistencia', icon: 'door-open', path: '/admin/asistencia-ingreso', exact: false }
      ]
    },
    {
      label: 'Cuenta',
      items: [
        { label: 'Perfil', icon: 'circle-user', path: '/admin/perfil', exact: false },
        { label: 'Configuración', icon: 'settings', path: '/admin/configuracion', exact: false }
      ]
    }
  ],
  padre: [
    {
      label: 'Principal',
      items: [
        { label: 'Dashboard', icon: 'house', path: '/padre/dashboard', exact: true }
      ]
    },
    {
      label: 'Información del Hijo',
      items: [
        { label: 'Perfil Hijo', icon: 'graduation-cap', path: '/padre/perfil-hijo', exact: false }
      ]
    },
    {
      label: 'Académico',
      items: [
        { label: 'Cursos', icon: 'book-open', path: '/padre/cursos', exact: false }
      ]
    },
    {
      label: 'Comunicación',
      items: [
        { label: 'Comunicados', icon: 'megaphone', path: '/padre/comunicados', exact: false },
        { label: 'Mensajería', icon: 'mail', path: '/padre/mensajeria', exact: false }
      ]
    },
    {
      label: 'Servicios',
      items: [
        { label: 'Pagos', icon: 'receipt-text', path: '/padre/pagos', exact: false }
      ]
    },
    {
      label: 'Cuenta',
      items: [
        { label: 'Mi perfil', icon: 'circle-user', path: '/padre/perfil', exact: false },
        { label: 'Configuración', icon: 'settings', path: '/padre/configuracion', exact: false }
      ]
    }
  ]
};

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, SidebarComponent],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
  host: {
    '[class.sidebar-collapsed]': 'isCollapsed() && !isMobile() && !courseWorkspace()',
  },
})
export class NavbarComponent implements OnInit, OnDestroy {
  // Estados del sidebar
  isCollapsed = signal(false);
  isDrawerOpen = signal(false);
  courseWorkspace = signal(false);

  protected readonly closeGlyph = SIDEBAR_GLYPHS['x'];
  
  // Computed signals
  user = computed(() => this.authService.user());
  userName = computed(() => this.user()?.name || 'Usuario');
  userPhoto = computed(() => this.user()?.photo);
  userRole = computed(() => this.authService.userRole());
  authenticated = computed(() => this.authService.authenticated());
  
  // Navegación agrupada por rol
  navigationGroups = computed(() => {
    const role = this.userRole();
    if (!role) return [];
    return NAV_ITEMS_BY_ROLE[role] || [];
  });
  
  // Labels de rol para mostrar
  roleLabel = computed(() => {
    const role = this.userRole();
    const labels: Record<UserRole, string> = {
      estudiante: 'Estudiante',
      profesor: 'Profesor',
      admin: 'Administrador',
      padre: 'Padre de Familia'
    };
    return labels[role || 'estudiante'] || 'Usuario';
  });
  
  // Rutas base por rol para el logo
  dashboardRoute = computed(() => {
    const role = this.userRole();
    if (role === 'profesor') return '/profesor/dashboard';
    if (role === 'admin') return '/admin/dashboard';
    if (role === 'padre') return '/padre/dashboard';
    return '/dashboard';
  });

  private routerSubscription?: Subscription;
  isMobile = signal(false);
  
  constructor(
    public authService: AuthService,
    private navBadges: NavBadgesService,
    private router: Router
  ) {
    // Detectar tamaño de pantalla
    this.checkMobile();
    this.courseWorkspace.set(isTeacherCourseWorkspaceUrl(this.router.url));

    this.routerSubscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.courseWorkspace.set(isTeacherCourseWorkspaceUrl(event.urlAfterRedirects));
        this.isDrawerOpen.set(false);
      });
    
    // Efecto para bloquear scroll del body cuando el drawer está abierto
    effect(() => {
      if (typeof document !== 'undefined') {
        if (this.isDrawerOpen()) {
          document.body.style.overflow = 'hidden';
        } else {
          document.body.style.overflow = '';
        }
      }
    });
  }
  
  ngOnInit() {
    if (this.authService.authenticated()) {
      this.navBadges.refresh();
    }
    // Detectar cambios de tamaño de ventana
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize.bind(this));
    }
  }
  
  ngOnDestroy() {
    this.routerSubscription?.unsubscribe();
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize.bind(this));
    }
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }
  
  @HostListener('window:resize')
  handleResize() {
    this.checkMobile();
  }
  
  private checkMobile() {
    if (typeof window !== 'undefined') {
      this.isMobile.set(window.innerWidth < 1024);
      // En mobile, el sidebar siempre debe estar cerrado por defecto
      if (window.innerWidth < 1024) {
        this.isCollapsed.set(false);
      } else {
        // Al girar la tableta con el menú abierto, la página no debe quedarse sin desplazamiento
        this.isDrawerOpen.set(false);
      }
    }
  }
  
  closeCourse() {
    const path = this.router.url.split('?')[0].split('#')[0];
    if (this.userRole() === 'profesor') {
      void this.router.navigateByUrl('/profesor/cursos');
      return;
    }
    if (/^\/tareas\/[^/]+/.test(path)) {
      void this.router.navigateByUrl('/cursos');
      return;
    }
    void this.router.navigateByUrl('/cursos');
  }

  toggleSidebar() {
    if (this.isMobile()) {
      this.isDrawerOpen.update(v => !v);
    } else {
      this.isCollapsed.update(v => !v);
    }
  }
  
  closeDrawer() {
    this.isDrawerOpen.set(false);
  }
  
  logout() {
    this.authService.logout();
  }
  
  getInitials(name: string): string {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }
}
