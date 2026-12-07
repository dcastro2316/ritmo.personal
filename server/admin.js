import { randomBytes } from 'node:crypto';
import { hashToken } from './db.js';
import { INVITE_HOURS, isToken } from './recovery.js';

const setupMinutes = 60;

export function isAdmin(db, userId) {
  return Boolean(userId && db.prepare('SELECT 1 FROM admins WHERE user_id = ?').get(userId));
}

export function issueAdminSetup(db, origin, now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  const result = db.prepare('INSERT INTO admin_setup (slot, token, expires) ' +
    'SELECT 1, ?, ? WHERE NOT EXISTS (SELECT 1 FROM admins) ' +
    'ON CONFLICT(slot) DO UPDATE SET token = excluded.token, expires = excluded.expires')
    .run(hashToken(token), now + setupMinutes * 60_000);
  if (!result.changes) return null;
  const url = new URL('/admin/configurar', origin);
  url.searchParams.set('token', token);
  return url;
}

export function hasAdminSetup(db, token, now = Date.now()) {
  return isToken(token) && Boolean(db.prepare('SELECT 1 FROM admin_setup WHERE token = ? AND expires > ? ' +
    'AND NOT EXISTS (SELECT 1 FROM admins)').get(hashToken(token), now));
}

export function createAdmin(db, { token, id, email, password }, now = Date.now()) {
  if (!isToken(token)) return 'invalid';
  db.exec('BEGIN IMMEDIATE');
  try {
    const claimed = db.prepare('DELETE FROM admin_setup WHERE token = ? AND expires > ? ' +
      'AND NOT EXISTS (SELECT 1 FROM admins) RETURNING slot')
      .get(hashToken(token), now);
    if (!claimed) {
      db.exec('ROLLBACK');
      return 'invalid';
    }
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      db.exec('ROLLBACK');
      return 'email_taken';
    }
    db.prepare('INSERT INTO users (id, email, password, created) VALUES (?, ?, ?, ?)').run(id, email, password, now);
    db.prepare('INSERT INTO admins VALUES (?)').run(id);
    db.exec('COMMIT');
    return 'created';
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function createInvitation(db, email, origin, now = Date.now()) {
  if (email && db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return null;
  const token = randomBytes(32).toString('base64url');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM invitations WHERE expires <= ?').run(now);
    if (email) db.prepare('DELETE FROM invitations WHERE email = ?').run(email);
    db.prepare('INSERT INTO invitations VALUES (?, ?, ?)')
      .run(hashToken(token), email, now + INVITE_HOURS * 3_600_000);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  const url = new URL('/convite', origin);
  url.searchParams.set('token', token);
  return url;
}
