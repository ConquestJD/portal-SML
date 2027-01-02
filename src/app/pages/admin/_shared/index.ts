/**
 * Barrel de exports de los primitivos compartidos del módulo admin.
 * Importar desde aquí para que los templates sean concisos.
 *
 *   import { ADMIN_SHARED } from '../_shared';
 *   @Component({ ..., imports: [..., ...ADMIN_SHARED] })
 */

import { AdminStatusBadgeComponent } from './components/status-badge/admin-status-badge.component';
import { AdminEmptyStateComponent } from './components/empty-state/admin-empty-state.component';
import { AdminBreadcrumbComponent } from './components/breadcrumb/admin-breadcrumb.component';
import { AdminPersonHeaderComponent } from './components/person-header/admin-person-header.component';
import { AdminInfoCardComponent, AdminInfoItemComponent } from './components/info-card/admin-info-card.component';
import { AdminTabsComponent } from './components/tabs/admin-tabs.component';
import { AdminGradeSelectorComponent } from './components/grade-selector/admin-grade-selector.component';
import { AdminTeacherSearchComboboxComponent } from './components/teacher-search-combobox/admin-teacher-search-combobox.component';
import { AdminPageHeadComponent } from './components/page-head/admin-page-head.component';
import { AdminRowMenuComponent } from './components/row-menu/admin-row-menu.component';
import { AdminDialogComponent } from './components/dialog/admin-dialog.component';
import { AdminEmailComponent } from './components/email/admin-email.component';
import { AdminIconComponent } from './components/icon/admin-icon.component';
import { AdminAvatarComponent } from './components/avatar/admin-avatar.component';
import { AdminRecordCardComponent } from './components/record-card/admin-record-card.component';
import { AdminMonthsComponent } from './components/months/admin-months.component';
import { AdminToastComponent } from './components/toast/admin-toast.component';
import { AdminAccountComponent } from './components/account/admin-account.component';
import { AdminAccessDialogComponent } from './components/access-dialog/admin-access-dialog.component';
import {
  GradeNamePipe, StatusLabelPipe, StatusBadgePipe, RoleLabelPipe, RelationshipLabelPipe, LevelLabelPipe,
} from './pipes/admin-pipes';

export * from './models/role.model';
export * from './pipes/admin-pipes';
export * from './components/status-badge/admin-status-badge.component';
export * from './components/empty-state/admin-empty-state.component';
export * from './components/breadcrumb/admin-breadcrumb.component';
export * from './components/person-header/admin-person-header.component';
export * from './components/info-card/admin-info-card.component';
export * from './components/tabs/admin-tabs.component';
export * from './components/grade-selector/admin-grade-selector.component';
export * from './components/teacher-search-combobox/admin-teacher-search-combobox.component';
export * from './components/access-dialog/admin-access-dialog.component';
export * from './components/page-head/admin-page-head.component';
export * from './components/row-menu/admin-row-menu.component';
export * from './components/dialog/admin-dialog.component';
export * from './components/email/admin-email.component';
export * from './pick-row';
export * from './components/icon/admin-icon.component';
export * from './components/avatar/admin-avatar.component';
export * from './components/record-card/admin-record-card.component';
export * from './components/months/admin-months.component';
export * from './components/toast/admin-toast.component';
export * from './components/course-cover/admin-course-cover.component';
export * from './components/week/admin-week.component';
export * from './components/account/admin-account.component';
export * from './format';
export * from './schedule';
export * from './report';
export * from './keep-filters';
export * from './notice';
export * from './go-back';
export * from './ficha-tab';

/** Estado de una carga: qué se le muestra a quien espera. */
export type Load = 'loading' | 'ready' | 'failed';

/** Piezas de las pantallas de Personas con el diseño nuevo (estilos en `_shared/people.css`). */
export const PEOPLE_SHARED = [
  AdminPageHeadComponent, AdminRowMenuComponent, AdminDialogComponent, AdminToastComponent,
  AdminAccessDialogComponent, AdminEmailComponent, AdminIconComponent, AdminAvatarComponent, GradeNamePipe,
] as const;

export const ADMIN_SHARED = [
  AdminStatusBadgeComponent,
  AdminEmptyStateComponent,
  AdminBreadcrumbComponent,
  AdminPersonHeaderComponent,
  AdminInfoCardComponent,
  AdminInfoItemComponent,
  AdminTabsComponent,
  AdminGradeSelectorComponent,
  AdminTeacherSearchComboboxComponent,
  AdminAccessDialogComponent,
  StatusLabelPipe,
  StatusBadgePipe,
  RoleLabelPipe,
  RelationshipLabelPipe,
  LevelLabelPipe,
] as const;
