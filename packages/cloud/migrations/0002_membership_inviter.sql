-- Who added each person to a workspace, kept from their invitation when it is accepted. Empty for whoever made the
-- workspace.
ALTER TABLE memberships ADD COLUMN invited_by TEXT;
