import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { measurementsFor, normalizeProfile, screeningFor } from '../app/personalizacao.js';
import { emailAddress, emailForSession, hashToken, openDatabase } from './db.js';
import { adminPage, adminSetupPage, invitePage, loginPage, recoveryPage, resetPage } from './pages.js';
import { createAdmin, createInvitation, hasAdminSetup, isAdmin } from './admin.js';
import { dashboard, periodFor, touchActivity } from './painel.js';
import { canResetPassword, createRecoveryMailer, isToken, resetPassword, sendPasswordReset } from './recovery.js';

process.umask(0o077);
const origin = new URL(process.env.APP_URL || 'http://127.0.0.1:3000');
const secure = origin.protocol === 'https:';
if ((!secure && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))) ||
    origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  throw new Error('APP_URL deve ser uma origem HTTPS ou um endereço local HTTP para teste.');
}

const cookieName = secure ? '__Host-ritmo' : 'ritmo';
const sessionAge = 30 * 86_400;
const db = openDatabase();
const scrypt = promisify(derive);
const dummyPassword = randomBytes(16).toString('hex') + ':' + randomBytes(64).toString('hex');
const sendRecoveryMail = await createRecoveryMailer(process.env);
const app = await readFile(new URL('../app/index.html', import.meta.url), 'utf8');
const assets = new Map([
  ['admin.js', 'text/javascript; charset=utf-8'],
  ['auth.js', 'text/javascript; charset=utf-8'],
  ['personalizacao.js', 'text/javascript; charset=utf-8'],
  ['ritmo-avatares.js', 'text/javascript; charset=utf-8'],
  ['ritmo-avatares.LICENSE.txt', 'text/plain; charset=utf-8'],
  ['vendor/three.min.js', 'text/javascript; charset=utf-8'],
  ['vendor/GLTFLoader.js', 'text/javascript; charset=utf-8'],
  ['vendor/THREE-LICENSE.txt', 'text/plain; charset=utf-8'],
  ['hero.webp', 'image/webp'],
  ['hero-feminino.webp', 'image/webp'],
  ['icon-180.png', 'image/png'],
  ['icon-192.png', 'image/png'],
  ['icon-512.png', 'image/png'],
  ['manifest.webmanifest', 'application/manifest+json'],
]);

// Static files get a content hash as ETag, so browsers revalidate with a 304 instead of downloading again.
const assetPath = asset => fileURLToPath(new URL('../app/' + asset, import.meta.url));
const etags = new Map([...assets.keys()].map(asset =>
  [asset, '"' + createHash('sha256').update(readFileSync(assetPath(asset))).digest('base64url').slice(0, 27) + '"']));

const cookie = (token, age) =>
  cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');

function sessionToken(req) {
  return (req.headers.cookie || '').split(';').map(item => item.trim())
    .find(item => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
}

function beginSession(res, userId, expectedPassword = null) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
  const inserted = db.prepare(`INSERT INTO sessions
    SELECT ?, id, ? FROM users WHERE id = ? AND (? IS NULL OR password = ?)`)
    .run(hashToken(token), Date.now() + sessionAge * 1000, userId, expectedPassword, expectedPassword);
  if (!inserted.changes) return false;
  res.setHeader('Set-Cookie', cookie(token, sessionAge));
  return true;
}

async function passwordHash(password, salt) {
  return scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 ** 2 });
}

async function passwordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await passwordHash(password, salt)).toString('hex');
}

async function readBody(req) {
  if (Number(req.headers['content-length'] || 0) > 8192) return null;
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 8192) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const write = (res, status, data, type = 'text/html; charset=utf-8') =>
  res.writeHead(status, { 'Content-Type': type }).end(data);
const json = (res, status, data) => write(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
const redirect = (res, location) => res.writeHead(303, { Location: location }).end();

function isSameOriginRequest(req) {
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite && fetchSite !== 'same-origin') return false;

  const requestOrigin = req.headers.origin;
  if (requestOrigin && requestOrigin !== 'null') return requestOrigin === origin.origin;
  if (fetchSite === 'same-origin') return true;

  const referrer = req.headers.referer;
  return Boolean(referrer && URL.canParse(referrer) && new URL(referrer).origin === origin.origin);
}


function allowed(scope, limit) {
  const now = Date.now();
  db.prepare('DELETE FROM attempts WHERE expires <= ?').run(now);
  const { hits } = db.prepare(`INSERT INTO attempts VALUES (?, 1, ?)
    ON CONFLICT(scope) DO UPDATE SET hits = hits + 1 RETURNING hits`)
    .get(scope, now + 15 * 60 * 1000);
  return hits <= limit;
}

function invitation(token) {
  return isToken(token) ? db.prepare('SELECT email FROM invitations WHERE token = ? AND expires > ?')
    .get(hashToken(token), Date.now()) : null;
}

async function handleAuth(req, res, path) {
  const ip = process.env.BEHIND_CADDY === '1'
    ? String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').at(-1).trim()
    : req.socket.remoteAddress;
  const requestRecovery = path === '/recuperar-senha';
  if (!allowed(path + ':' + hashToken(String(ip)), requestRecovery ? 12 : 40)) {
    res.setHeader('Retry-After', '900');
    const error = 'Muitas tentativas. Tente de novo em alguns minutos.';
    return write(res, 429, requestRecovery ? recoveryPage({ emailEnabled: Boolean(sendRecoveryMail), error }) : loginPage(error));
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return write(res, 415, loginPage('Envie os dados pelo formulário.'));
  }
  const body = await readBody(req);
  if (body === null) return write(res, 413, loginPage('Dados acima do limite.'));
  const fields = new URLSearchParams(body);
  if (requestRecovery) {
    if (!sendRecoveryMail) return write(res, 200, recoveryPage());
    const email = emailAddress(fields.get('email'));
    if (email && allowed('recovery-email:' + hashToken(email), 3)) {
      setImmediate(() => {
        sendPasswordReset(db, email, origin, sendRecoveryMail).catch(() => {
          console.error('Falha ao enviar e-mail de recuperação do Ritmo.');
        });
      });
    }
    return write(res, 200, recoveryPage({ emailEnabled: true, requested: true }));
  }

  const password = fields.get('password') || '';
  if (path === '/redefinir-senha') {
    const token = fields.get('token');
    if (!canResetPassword(db, token)) return write(res, 410, resetPage());
    if (password.length < 12 || password.length > 128 || password !== fields.get('confirmation')) {
      return write(res, 422, resetPage(token, 'Use de 12 a 128 caracteres e repita a mesma senha no campo de confirmação.'));
    }
    if (!resetPassword(db, token, await passwordRecord(password))) return write(res, 410, resetPage());
    res.setHeader('Set-Cookie', cookie('', 0));
    return redirect(res, '/?senha=atualizada');
  }

  if (path === '/entrar') {
    const email = emailAddress(fields.get('email'));
    if (!email || !password || password.length > 128) return write(res, 401, loginPage('E-mail ou senha inválidos.'));
    const emailScope = 'login-email:' + hashToken(email), pairScope = 'login-pair:' + hashToken(email + '|' + ip);
    if (!allowed(pairScope, 12) || !allowed(emailScope, 120)) {
      res.setHeader('Retry-After', '900');
      return write(res, 429, loginPage('Muitas tentativas. Tente de novo em alguns minutos.'));
    }
    const user = db.prepare('SELECT id, password FROM users WHERE email = ?').get(email);
    const [salt, expected] = (user?.password ?? dummyPassword).split(':');
    if (!timingSafeEqual(await passwordHash(password, salt), Buffer.from(expected, 'hex')) || !user) {
      return write(res, 401, loginPage('E-mail ou senha inválidos.'));
    }
    if (!beginSession(res, user.id, user.password)) return write(res, 401, loginPage('E-mail ou senha inválidos.'));
    db.prepare('DELETE FROM attempts WHERE scope = ?').run(pairScope);
    const old = sessionToken(req);
    if (isToken(old)) db.prepare('DELETE FROM sessions WHERE token = ?').run(hashToken(old));
    return redirect(res, '/');
  }

  if (path === '/admin/configurar') {
    const setupToken = fields.get('token');
    if (!hasAdminSetup(db, setupToken)) return write(res, 410, adminSetupPage());
    const email = emailAddress(fields.get('email'));
    if (!email || password.length < 12 || password.length > 128) {
      return write(res, 422, adminSetupPage(setupToken, 'Informe um e-mail válido e uma senha de 12 a 128 caracteres.'));
    }
    if (fields.has('confirmation') && fields.get('confirmation') !== password) {
      return write(res, 422, adminSetupPage(setupToken, 'A senha e a confirmação são diferentes.'));
    }
    const id = randomUUID();
    const result = createAdmin(db, { token: setupToken, id, email, password: await passwordRecord(password) });
    if (result === 'invalid') return write(res, 410, adminSetupPage());
    if (result === 'email_taken') return write(res, 409, adminSetupPage(setupToken, 'Esse e-mail já tem uma conta. Use outro endereço para a administração.'));
    beginSession(res, id);
    return redirect(res, '/admin');
  }

  const token = fields.get('token');
  const invite = invitation(token);
  if (!invite) return write(res, 410, invitePage());
  if (password.length < 12 || password.length > 128) {
    return write(res, 422, invitePage(token, invite.email, 'A senha deve ter de 12 a 128 caracteres.'));
  }
  if (fields.has('confirmation') && fields.get('confirmation') !== password) {
    return write(res, 422, invitePage(token, invite.email, 'A senha e a confirmação são diferentes.'));
  }
  const claimedEmail = invite.email || emailAddress(fields.get('email'));
  if (!claimedEmail) return write(res, 422, invitePage(token, invite.email, 'Informe um e-mail válido.'));
  const record = await passwordRecord(password);
  const id = randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try {
    const claimed = db.prepare('DELETE FROM invitations WHERE token = ? AND expires > ? RETURNING email')
      .get(hashToken(token), Date.now());
    if (!claimed) {
      db.exec('ROLLBACK');
      return write(res, 410, invitePage());
    }
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(claimedEmail)) {
      db.exec('ROLLBACK');
      return write(res, 409, invitePage(token, invite.email, 'Já existe uma conta com esse e-mail. Use a opção de entrar.'));
    }
    db.prepare('INSERT INTO users (id, email, password, created) VALUES (?, ?, ?, ?)').run(id, claimedEmail, record, Date.now());
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  beginSession(res, id);
  return redirect(res, '/#perfil');
}

async function adminInvite(req, res, user) {
  const wantsJson = req.headers.accept?.includes('application/json');
  const respond = (status, data) => wantsJson
    ? json(res, status, data)
    : write(res, status, adminPage({ ...data, mailEnabled: Boolean(sendRecoveryMail) }));
  if (!isAdmin(db, user?.id)) {
    const error = 'Entre com a conta de administrador para gerar convites.';
    return wantsJson ? json(res, 403, { error }) : write(res, 403, loginPage(error));
  }
  if (!allowed('admin-invite:' + user.id, 30)) {
    res.setHeader('Retry-After', '900');
    return respond(429, { error: 'Muitos convites gerados. Aguarde alguns minutos.' });
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return respond(415, { error: 'Envie os dados pelo formulário.' });
  }
  const body = await readBody(req);
  if (body === null) return respond(413, { error: 'Dados acima do limite.' });
  const fields = new URLSearchParams(body);
  const value = fields.get('email')?.trim() || '';
  const email = emailAddress(value);
  const send = fields.get('send') === '1';
  if (value && !email) return respond(422, { error: 'Informe um e-mail válido ou deixe o campo vazio.' });
  if (send && !sendRecoveryMail) return respond(503, { error: 'O envio por e-mail não está configurado no servidor. Gere o link e copie.' });
  if (send && !email) return respond(422, { error: 'Informe o e-mail do convidado para enviar o convite.' });
  if (send && !allowed('invite-mail:' + hashToken(email), 3)) {
    return respond(429, { error: 'Esse e-mail já recebeu convites demais. Aguarde alguns minutos ou copie o link.' });
  }
  const link = createInvitation(db, email, origin);
  if (!link) return respond(409, { error: 'Já existe uma conta com esse e-mail.' });
  if (!send) return respond(201, { link: link.href });
  try {
    await sendRecoveryMail.invite(email, link, user.email);
    return respond(201, { link: link.href, sent: email });
  } catch {
    console.error('Falha ao enviar e-mail de convite do Ritmo.');
    // The invitation stays valid, so the administrator can still copy and share the link.
    return respond(201, { link: link.href, warning: 'O convite foi gerado, mas o e-mail não foi enviado. Copie o link e envie de outra forma.' });
  }
}

async function perfil(req, res, user) {
  if (!user) return json(res, 401, { error: 'Entre para acessar seu perfil.' });
  if (req.method === 'GET') {
    const row = db.prepare('SELECT preferences FROM profiles WHERE user_id = ?').get(user.id);
    return json(res, 200, { profile: row ? normalizeProfile(JSON.parse(row.preferences)) : null, account: user.id, admin: isAdmin(db, user.id) });
  }
  if (req.method !== 'PUT') {
    res.setHeader('Allow', 'GET, PUT');
    return json(res, 405, { error: 'Método indisponível.' });
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return json(res, 415, { error: 'Envie os dados em JSON.' });
  }
  const body = await readBody(req);
  if (body === null) return json(res, 413, { error: 'Dados do perfil acima do limite.' });
  let profile;
  let input;
  try {
    input = JSON.parse(body);
    profile = normalizeProfile(input);
  }
  catch { return json(res, 400, { error: 'Os dados do perfil são inválidos.' }); }
  if (!profile) {
    const error = measurementsFor(input || {}).error || screeningFor(input || {}).error;
    return json(res, 422, { error: error || 'Confira os campos e confirme que você tem 18 anos ou mais.' });
  }
  db.prepare(`INSERT INTO profiles VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET preferences = excluded.preferences`).run(user.id, JSON.stringify(profile));
  return json(res, 200, { profile });
}

async function readJson(req, res) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    json(res, 415, { error: 'Envie os dados em JSON.' });
    return null;
  }
  const body = await readBody(req);
  if (body === null) {
    json(res, 413, { error: 'Dados acima do limite.' });
    return null;
  }
  try {
    const value = JSON.parse(body);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  json(res, 400, { error: 'Dados inválidos.' });
  return null;
}

async function checkPassword(userId, password) {
  const row = db.prepare('SELECT password FROM users WHERE id = ?').get(userId);
  if (!row || typeof password !== 'string' || !password || password.length > 128) return null;
  const [salt, expected] = row.password.split(':');
  return timingSafeEqual(await passwordHash(password, salt), Buffer.from(expected, 'hex')) ? row.password : null;
}

async function account(req, res, user, path) {
  if (!user) return json(res, 401, { error: 'Entre para continuar.' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'Método indisponível.' });
  }
  const token = hashToken(sessionToken(req));
  if (path === '/api/sessoes/encerrar') {
    const { changes } = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(user.id, token);
    return json(res, 200, { ended: changes });
  }
  if (!allowed('account:' + user.id, 10)) {
    res.setHeader('Retry-After', '900');
    return json(res, 429, { error: 'Muitas tentativas. Tente de novo em alguns minutos.' });
  }
  const input = await readJson(req, res);
  if (!input) return;
  const current = await checkPassword(user.id, path === '/api/senha' ? input.current : input.password);
  if (!current) return json(res, 403, { error: path === '/api/senha' ? 'A senha atual está incorreta.' : 'Senha incorreta.' });

  if (path === '/api/senha') {
    const { password, confirmation } = input;
    if (typeof password !== 'string' || password.length < 12 || password.length > 128 || password !== confirmation) {
      return json(res, 422, { error: 'Use de 12 a 128 caracteres e repita a mesma senha na confirmação.' });
    }
    const record = await passwordRecord(password);
    db.exec('BEGIN IMMEDIATE');
    try {
      const updated = db.prepare('UPDATE users SET password = ? WHERE id = ? AND password = ?').run(record, user.id, current);
      if (!updated.changes) {
        db.exec('ROLLBACK');
        return json(res, 409, { error: 'A senha mudou em outro aparelho. Entre de novo.' });
      }
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    beginSession(res, user.id, record);
    return json(res, 200, { ok: true });
  }

  if (isAdmin(db, user.id)) return json(res, 409, { error: 'A conta de administração não pode ser excluída pelo app.' });
  db.prepare('DELETE FROM users WHERE id = ? AND password = ?').run(user.id, current);
  res.setHeader('Set-Cookie', cookie('', 0));
  return json(res, 200, { ok: true });
}

const server = createServer({ requestTimeout: 20_000, headersTimeout: 10_000 }, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'strict-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  const nonce = randomBytes(16).toString('base64');
  // O GLTFLoader lê texturas internas por URLs blob: em navegadores com ImageBitmap.
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'nonce-" + nonce +
    "'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: https://cdn.jsdelivr.net; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const url = new URL(req.url, origin);
    const get = req.method === 'GET' || req.method === 'HEAD';
    if (!get && !isSameOriginRequest(req)) {
      return json(res, 403, { error: 'Origem inválida.' });
    }

    const asset = url.pathname.slice(1);
    if (get && assets.has(asset)) {
      const file = assetPath(asset);
      const etag = etags.get(asset);
      if (req.headers['if-none-match'] === etag) {
        return res.writeHead(304, { ETag: etag, 'Cache-Control': 'public, max-age=300' }).end();
      }
      res.writeHead(200, { 'Content-Type': assets.get(asset), 'Content-Length': statSync(file).size, 'Cache-Control': 'public, max-age=300', ETag: etag });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      stream.on('error', () => res.destroy());
      return stream.pipe(res);
    }

    const token = sessionToken(req);
    const user = isToken(token) ? emailForSession(db, token) : null;
    if (user) touchActivity(db, user.id);
    if (get && (url.pathname === '/' || url.pathname === '/index.html')) {
      const notice = url.searchParams.get('senha') === 'atualizada' ? 'senha' : url.searchParams.get('conta') === 'excluida' ? 'conta' : '';
      return write(res, 200, user ? app.replaceAll('%%RITMO_NONCE%%', nonce) : loginPage('', notice));
    }
    if (get && url.pathname === '/convite') {
      const inviteToken = url.searchParams.get('token');
      const invite = invitation(inviteToken);
      return invite ? write(res, 200, invitePage(inviteToken, invite.email)) : write(res, 410, invitePage());
    }
    if (get && url.pathname === '/recuperar-senha') {
      return write(res, 200, recoveryPage({ emailEnabled: Boolean(sendRecoveryMail) }));
    }
    if (get && url.pathname === '/redefinir-senha') {
      const token = url.searchParams.get('token');
      return canResetPassword(db, token) ? write(res, 200, resetPage(token)) : write(res, 410, resetPage());
    }
    if (get && url.pathname === '/admin/configurar') {
      const token = url.searchParams.get('token');
      return hasAdminSetup(db, token) ? write(res, 200, adminSetupPage(token)) : write(res, 410, adminSetupPage());
    }
    if (get && url.pathname === '/admin') {
      return isAdmin(db, user?.id)
        ? write(res, 200, adminPage({ mailEnabled: Boolean(sendRecoveryMail) }))
        : write(res, 403, loginPage('Entre com a conta de administrador para gerenciar os convites.'));
    }
    if (get && url.pathname === '/admin/api/painel') {
      if (!isAdmin(db, user?.id)) return json(res, 403, { error: 'Entre com a conta de administrador para ver o painel.' });
      const period = periodFor(url.searchParams.get('de'), url.searchParams.get('ate'));
      return period.error ? json(res, 422, period) : json(res, 200, dashboard(db, period));
    }
    if (req.method === 'POST' && url.pathname === '/api/presenca') {
      // O registro de atividade já foi feito acima; este endpoint só mantém o "usando agora" em dia.
      return user ? res.writeHead(204).end() : json(res, 401, { error: 'Entre para continuar.' });
    }
    if (req.method === 'POST' && url.pathname === '/admin/convites') return await adminInvite(req, res, user);
    if (req.method === 'POST' && ['/convite', '/entrar', '/recuperar-senha', '/redefinir-senha', '/admin/configurar'].includes(url.pathname)) {
      return await handleAuth(req, res, url.pathname);
    }
    if (req.method === 'POST' && url.pathname === '/sair') {
      if (user) db.prepare('DELETE FROM sessions WHERE token = ?').run(hashToken(token));
      res.setHeader('Set-Cookie', cookie('', 0));
      return redirect(res, '/');
    }
    if (url.pathname === '/api/perfil') return await perfil(req, res, user);
    if (['/api/senha', '/api/sessoes/encerrar', '/api/conta/excluir'].includes(url.pathname)) return await account(req, res, user, url.pathname);
    return write(res, 404, 'Página não encontrada.', 'text/plain; charset=utf-8');
  } catch (error) {
    console.error('Falha no servidor do Ritmo.', error.code ?? error.name);
    if (!res.headersSent) json(res, 500, { error: 'O serviço está temporariamente indisponível.' });
    else res.destroy();
  }
});

server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('Ritmo Personal em ' + origin.origin);
});
