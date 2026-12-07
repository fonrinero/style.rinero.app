-- Existing shops keep their age policies. Owners explicitly enable individual children's services.
SET @rinero_children_column_sql = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE services ADD COLUMN children_allowed BOOLEAN NOT NULL DEFAULT FALSE AFTER audience',
    'SELECT 1')
  FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'services' AND column_name = 'children_allowed'
);
PREPARE rinero_children_column FROM @rinero_children_column_sql;
EXECUTE rinero_children_column;
DEALLOCATE PREPARE rinero_children_column;
