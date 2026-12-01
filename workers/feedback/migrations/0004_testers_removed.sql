-- A removed tester keeps their row, so their id is never handed to someone else and a live Access session
-- cannot quietly recreate them. Adding them again clears the mark.
ALTER TABLE testers ADD COLUMN removed_at INTEGER;
