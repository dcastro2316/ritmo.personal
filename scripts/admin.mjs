import { openDatabase } from '../server/db.js';
import { issueAdminSetup } from '../server/admin.js';

process.umask(0o077);
const db = openDatabase();
const origin = new URL(process.env.APP_URL || 'http://127.0.0.1:3000');
const link = issueAdminSetup(db, origin);
if (!link) {
  console.error('A conta de administração já foi criada.');
  process.exit(1);
}
console.log(link.href);
