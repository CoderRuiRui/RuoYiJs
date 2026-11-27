import fs from 'node:fs';

const migrationFiles = [
  [1, 'initial', '0001_initial.sql'],
  [2, 'ui-menu', '0002_ui_menu.sql'],
  [3, 'feature-completion', '0003_feature_completion.sql'],
  [4, 'menu-type-fix', '0004_menu_type_fix.sql'],
  [5, 'menu-layout-fix', '0005_menu_layout_fix.sql'],
  [6, 'monitor-label', '0006_monitor_label.sql'],
  [7, 'remove-avatar-blob', '0007_remove_avatar_blob.sql'],
  [8, 'tools-production', '0008_tools_production.sql'],
  [9, 'shared-services', '0009_shared_services.sql'],
  [10, 'remove-form-center', '0010_remove_form_center.sql']
];

const seedFiles = [
  [1, 'ruoyi', '0001_ruoyi.sql'],
  [2, 'full-menu', '0002_full_menu.sql'],
  [3, 'full-data', '0003_full_data.sql']
];

function read(directory, file) {
  return fs.readFileSync(new URL(`../../workers/sqlite/${directory}/${file}`, import.meta.url), 'utf8');
}

export function loadMigrations() {
  return migrationFiles.map(([version, name, file]) => ({ version, name, sql: read('migrations', file) }));
}

export function loadSeeds() {
  return seedFiles.map(([version, name, file]) => ({ version, name, sql: read('seeds', file) }));
}
