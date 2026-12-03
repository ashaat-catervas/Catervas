-- The account database: one D1 database shared by every workspace. It holds what lists a person's workspaces
-- and who may reach them. Everything inside a workspace is in the workspace's own object.

-- A person Catervas knows, by the id the identity piece gives them.
CREATE TABLE people (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER
);

-- A workspace, with its settings as the dashboard writes them. Its contents are in its own object.
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  spec TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- A person's role in a workspace: owner or member.
CREATE TABLE memberships (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, person_id)
);
CREATE INDEX memberships_by_person ON memberships (person_id);

-- Someone asked to join a workspace who has not signed in yet, by email address.
CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  invited_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (workspace_id, email)
);
CREATE INDEX invitations_by_email ON invitations (email);

-- Each workspace's agents. Each agent has an object of its own; this list says which workspace it is in.
CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX agents_by_workspace ON agents (workspace_id);

-- The workspace of a page, spreadsheet, design, folder, whiteboard, job or run, by its id, for the calls that
-- name only that id. The workspace's object writes a row when it makes one.
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('item', 'folder', 'board', 'job', 'run')),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE INDEX places_by_workspace ON places (workspace_id);
