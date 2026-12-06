import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../server/db.js';
import { canResetPassword, createRecoveryMailer, sendPasswordReset } from '../server/recovery.js';

test('solicitação por e-mail evita reenvio e libera nova tentativa após erro de entrega', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ritmo-recovery-'));
  const db = openDatabase(directory);
  try {
    const email = 'teste@example.test';
    db.prepare('INSERT INTO users VALUES (?, ?, ?)').run('test-user', email, 'test-password-record');
    let messages = 0, current;
    const smtp = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_FROM: 'ritmo@example.test',
      SMTP_USER: 'ritmo@example.test', SMTP_PASSWORD: 'ficticio' };
    assert.equal(await createRecoveryMailer({}), null);
    await assert.rejects(createRecoveryMailer({ SMTP_HOST: 'smtp.example.test' }));
    const send = await createRecoveryMailer(smtp, options => {
      assert.equal(options.requireTLS, true);
      assert.equal(options.secure, false);
      return { async sendMail(mail) {
        assert.equal(mail.to.address, email);
        assert.match(mail.text, /30 minutos/);
        current = new URL(mail.text.split('\n').find(line => line.startsWith('https://')));
        messages++;
        if (messages === 1) throw new Error('falha simulada');
      } };
    });
    const origin = 'https://ritmo.example.test';
    await sendPasswordReset(db, 'desconhecido@example.test', origin, send);
    assert.equal(messages, 0);
    await assert.rejects(sendPasswordReset(db, email, origin, send), /falha simulada/);
    assert.equal(canResetPassword(db, current.searchParams.get('token')), false);
    await sendPasswordReset(db, email, origin, send);
    await sendPasswordReset(db, email, origin, send);
    assert.equal(messages, 2);
    assert.equal(current.origin, origin);
    assert.equal(current.pathname, '/redefinir-senha');
    assert.equal(canResetPassword(db, current.searchParams.get('token')), true);
  } finally {
    db.close();
    await rm(directory, { force: true, recursive: true });
  }
});
