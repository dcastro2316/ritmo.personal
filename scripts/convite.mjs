import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { emailAddress, hashToken, openDatabase } from '../server/db.js';

process.umask(0o077);
const { values } = parseArgs({
  options: { email: { type: 'string' }, url: { type: 'string' }, horas: { type: 'string', default: '72' } },
});
const email = emailAddress(values.email);
const hours = Number(values.horas);
let base;
try { base = new URL(values.url ?? process.env.APP_URL); } catch {}
const local = base?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
if (!email || !Number.isInteger(hours) || hours < 1 || hours > 168 ||
    (!local && base?.protocol !== 'https:') || base.username || base.password) {
  console.error('Uso: npm run convite -- --email pessoa@exemplo.com --url https://ritmo.exemplo.com [--horas 72]');
  process.exit(1);
}

const db = openDatabase();
if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
  console.error('Esse e-mail já tem uma conta no Ritmo.');
  process.exit(1);
}
const token = randomBytes(32).toString('base64url');
db.exec('BEGIN IMMEDIATE');
try {
  db.prepare('DELETE FROM invitations WHERE email = ? OR expires <= ?').run(email, Date.now());
  db.prepare('INSERT INTO invitations (token, email, expires) VALUES (?, ?, ?)')
    .run(hashToken(token), email, Date.now() + hours * 3_600_000);
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}
const invite = new URL('/convite', base);
invite.searchParams.set('token', token);
console.log(invite.href);
