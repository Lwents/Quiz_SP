-- Optional screenshot image (compressed data URL) attached to a user issue report.
ALTER TABLE issue_reports ADD COLUMN IF NOT EXISTS screenshot_data text;
