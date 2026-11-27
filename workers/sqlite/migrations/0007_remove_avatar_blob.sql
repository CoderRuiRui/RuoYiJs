DROP INDEX IF EXISTS idx_sys_user_avatar;
ALTER TABLE sys_user DROP COLUMN avatar_attachment_id;
DROP TABLE IF EXISTS app_attachment;
UPDATE sys_user
SET avatar = 'avatar-01'
WHERE avatar NOT IN (
  'avatar-01','avatar-02','avatar-03','avatar-04','avatar-05','avatar-06',
  'avatar-07','avatar-08','avatar-09','avatar-10','avatar-11','avatar-12'
);