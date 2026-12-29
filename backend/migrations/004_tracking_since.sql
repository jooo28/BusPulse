-- When tracking was last turned back on. Locations recorded before this are refused, so a
-- phone that resends what it logged during a pause cannot publish it afterwards.
-- Null means tracking has not been resumed since this column exists.
ALTER TABLE buses ADD COLUMN tracking_since TIMESTAMPTZ;
