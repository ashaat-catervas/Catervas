-- Each invited person starts alone (owner, 6 December 2026). A first Owner invites a new person to Catervas Cloud
-- itself, with no workspace; the invitation ends when nobody signs in with it within seven days. A person who
-- arrived with one is let in from then on (admitted_at), and makes their own first workspace. Each person keeps their
-- own answers to the onboarding (first_use, as JSON), as a person's own computer keeps them in its vault.
CREATE TABLE cloud_invitations (
  email TEXT PRIMARY KEY,
  invited_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
ALTER TABLE people ADD COLUMN admitted_at INTEGER;
ALTER TABLE people ADD COLUMN first_use TEXT;
