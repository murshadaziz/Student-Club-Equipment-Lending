-- Club Gear Room: schema (SQLite)
-- Run through db/seed.php, which drops and recreates everything.

PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS items;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  email         TEXT NOT NULL UNIQUE,
  student_id    TEXT NOT NULL UNIQUE CHECK (student_id GLOB '[0-9][0-9][0-9][0-9][0-9][0-9]'),
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'manager')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE items (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  category       TEXT NOT NULL,
  item_condition TEXT NOT NULL CHECK (item_condition IN ('Good', 'Fair', 'Needs repair'))
);

-- One item has many reservations; one user has many reservations.
-- Item status (Available / Reserved / In use / Under repair) is calculated, not stored.
CREATE TABLE reservations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id     INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date  TEXT NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  end_date    TEXT NOT NULL CHECK (end_date   GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  purpose     TEXT NOT NULL CHECK (length(purpose) BETWEEN 5 AND 200),
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'returned')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  returned_at TEXT,
  CHECK (end_date >= start_date)
);

CREATE INDEX idx_res_item_status ON reservations (item_id, status);
CREATE INDEX idx_res_user ON reservations (user_id);
