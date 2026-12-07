import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const hashToken = token => createHash('sha256').update(token).digest('hex');
export const emailAddress = input => {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
};

export function openDatabase(directory = process.env.DATA_DIR || './data') {
  const path = resolve(directory);
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(resolve(path, 'ritmo.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS invitations (
      token TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admins (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS admin_setup (
      slot INTEGER PRIMARY KEY CHECK (slot = 1),
      token TEXT UNIQUE NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      preferences TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (
      scope TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS activity (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      PRIMARY KEY (user_id, day)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS activity_day ON activity(day);
  `);
  // Contas criadas antes desta coluna ficam sem data de cadastro (NULL).
  const columns = new Set(db.prepare('PRAGMA table_info(users)').all().map(column => column.name));
  if (!columns.has('created')) db.exec('ALTER TABLE users ADD COLUMN created INTEGER');
  if (!columns.has('last_seen')) db.exec('ALTER TABLE users ADD COLUMN last_seen INTEGER');
  return db;
}

export const emailForSession = (db, token) => token ? db.prepare(`
  SELECT users.id, users.email FROM users
  JOIN sessions ON sessions.user_id = users.id
  WHERE sessions.token = ? AND sessions.expires > ?
`).get(hashToken(token), Date.now()) : null;
