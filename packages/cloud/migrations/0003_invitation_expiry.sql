-- An invitation ends when nobody has signed in with it within seven days. The invitations already waiting when
-- this step runs get their seven days counted from now (owner, 28 November 2026), so that none ends at once.
ALTER TABLE invitations ADD COLUMN expires_at INTEGER;
UPDATE invitations SET expires_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 + 7 * 24 * 60 * 60 * 1000;
