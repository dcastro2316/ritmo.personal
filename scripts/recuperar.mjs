import { parseArgs } from 'node:util';
import { emailAddress, openDatabase } from '../server/db.js';
import { issuePasswordReset } from '../server/recovery.js';

process.umask(0o077);
const { values } = parseArgs({ options: { email: { type: 'string' }, url: { type: 'string' } } });
const email = emailAddress(values.email);
let origin;
try { origin = new URL(values.url ?? process.env.APP_URL); } catch {}
const local = origin?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
if (!email || (!local && origin?.protocol !== 'https:') ||
    origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  console.error('Uso: node scripts/recuperar.mjs --email pessoa@exemplo.com --url https://ritmo.exemplo.com');
  process.exit(1);
}

const db = openDatabase();
const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
if (!user) {
  console.error('Não há conta associada a esse e-mail.');
  process.exit(1);
}
const { link } = issuePasswordReset(db, user.id, origin, { replace: true });
console.log(link.href);
