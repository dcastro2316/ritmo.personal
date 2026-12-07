import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { emailAddress, hashToken } from './db.js';

export const RESET_MINUTES = 30;
export const INVITE_HOURS = 72;
export const isToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);

export function issuePasswordReset(db, userId, origin, { replace = false, now = Date.now() } = {}) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM password_resets WHERE expires <= ?').run(now);
  const sql = replace
    ? 'INSERT INTO password_resets VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET token = excluded.token, expires = excluded.expires'
    : 'INSERT INTO password_resets VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING';
  const result = db.prepare(sql).run(userId, hashToken(token), now + RESET_MINUTES * 60_000);
  if (!result.changes) return null;
  const link = new URL('/redefinir-senha', origin);
  link.searchParams.set('token', token);
  return { link, tokenHash: hashToken(token) };
}

export function canResetPassword(db, token, now = Date.now()) {
  return isToken(token) && Boolean(db.prepare(
    'SELECT 1 FROM password_resets WHERE token = ? AND expires > ?',
  ).get(hashToken(token), now));
}

export function resetPassword(db, token, passwordRecord, now = Date.now()) {
  if (!isToken(token)) return false;
  db.exec('BEGIN IMMEDIATE');
  try {
    const record = db.prepare(
      'DELETE FROM password_resets WHERE token = ? AND expires > ? RETURNING user_id',
    ).get(hashToken(token), now);
    if (record) {
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(passwordRecord, record.user_id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);
    }
    db.exec('COMMIT');
    return Boolean(record);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export async function createRecoveryMailer(env, factory) {
  const host = env.SMTP_HOST;
  const port = Number(env.SMTP_PORT || 587);
  const from = emailAddress(env.SMTP_FROM);
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASSWORD_FILE
    ? (await readFile(env.SMTP_PASSWORD_FILE, 'utf8')).replace(/\r?\n$/, '')
    : env.SMTP_PASSWORD;
  if (!host && !from && !user && !pass) return null;
  if (!host || !from || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP incompleto: configure SMTP_HOST, SMTP_FROM, SMTP_USER e SMTP_PASSWORD.');
  }
  const createTransport = factory ?? (await import('nodemailer')).default.createTransport;
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass },
    connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 12_000,
  });

  const mail = (to, subject, text, replyTo) => transport.sendMail({
    from: { name: 'Ritmo Personal', address: from },
    to: { address: to },
    ...(replyTo ? { replyTo: { address: replyTo } } : {}),
    subject,
    text,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const reset = (to, link) => mail(to, 'Redefina sua senha do Ritmo Personal',
    'Use o link abaixo para criar uma nova senha do Ritmo Personal. Ele é de uso único e expira em ' +
      RESET_MINUTES + ' minutos.\n\n' + link.href + '\n\nSe você não pediu a redefinição, ignore esta mensagem.');
  // Invitation e-mail. Replies go to the administrator who sent it.
  reset.invite = (to, link, replyTo) => mail(to, 'Seu convite para o Ritmo Personal',
    'Olá!\n\nVocê recebeu um convite para criar sua conta no Ritmo Personal, com treinos em casa, ' +
      'sugestões de refeições e acompanhamento do seu progresso.\n\nCrie sua senha pelo link abaixo. ' +
      'Ele é de uso único e vale por ' + INVITE_HOURS + ' horas.\n\n' + link.href +
      '\n\nSe você não esperava este convite, ignore esta mensagem.' +
      (replyTo ? '\nPara falar com quem enviou o convite, responda este e-mail.' : ''), replyTo);
  return reset;
}

export async function sendPasswordReset(db, email, origin, send) {
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (!user) return;
  const reset = issuePasswordReset(db, user.id, origin);
  if (!reset) return;
  try {
    await send(email, reset.link);
  } catch (error) {
    db.prepare('DELETE FROM password_resets WHERE token = ?').run(reset.tokenHash);
    throw error;
  }
}
