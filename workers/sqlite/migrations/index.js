import initialSql from './0001_initial.sql?raw';
import uiMenuSql from './0002_ui_menu.sql?raw';
import featureSql from './0003_feature_completion.sql?raw';
import menuTypeFixSql from './0004_menu_type_fix.sql?raw';
import menuLayoutFixSql from './0005_menu_layout_fix.sql?raw';
import monitorLabelSql from './0006_monitor_label.sql?raw';
import removeAvatarBlobSql from './0007_remove_avatar_blob.sql?raw';
import toolsProductionSql from './0008_tools_production.sql?raw';
import sharedServicesSql from './0009_shared_services.sql?raw';
import removeFormCenterSql from './0010_remove_form_center.sql?raw';

export const migrations = Object.freeze([
  { version: 1, name: 'initial', sql: initialSql },
  { version: 2, name: 'ui-menu', sql: uiMenuSql },
  { version: 3, name: 'feature-completion', sql: featureSql },
  { version: 4, name: 'menu-type-fix', sql: menuTypeFixSql },
  { version: 5, name: 'menu-layout-fix', sql: menuLayoutFixSql },
  { version: 6, name: 'monitor-label', sql: monitorLabelSql },
  { version: 7, name: 'remove-avatar-blob', sql: removeAvatarBlobSql },
  { version: 8, name: 'tools-production', sql: toolsProductionSql },
  { version: 9, name: 'shared-services', sql: sharedServicesSql },
  { version: 10, name: 'remove-form-center', sql: removeFormCenterSql }
]);
