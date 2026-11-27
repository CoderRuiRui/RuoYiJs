import ruoyiSeedSql from './0001_ruoyi.sql?raw';
import fullMenuSql from './0002_full_menu.sql?raw';
import fullDataSql from './0003_full_data.sql?raw';

export const seeds = Object.freeze([
  { version: 1, name: 'ruoyi', sql: ruoyiSeedSql },
  { version: 2, name: 'full-menu', sql: fullMenuSql },
  { version: 3, name: 'full-data', sql: fullDataSql }
]);
