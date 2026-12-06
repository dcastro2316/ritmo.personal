import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULTS } from '../app/personalizacao.js';
import { hashToken, openDatabase } from '../server/db.js';

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

test('convites, painel administrativo, isolamento de perfis, login e recuperação de senha', { timeout: 25_000 }, async t => {
  const data = await mkdtemp(join(tmpdir(), 'ritmo-test-'));
  const port = await freePort();
  const origin = 'http://127.0.0.1:' + port;
  const env = { ...process.env, PORT: String(port), APP_URL: origin, DATA_DIR: data, HOST: '127.0.0.1' };
  const proc = spawn(process.execPath, ['server/index.js'], { env });
  let errors = '';
  proc.stderr.on('data', chunk => { errors += chunk; });
  t.after(async () => {
    if (proc.exitCode === null && proc.signalCode === null) {
      proc.kill();
      await once(proc, 'exit');
    }
    await rm(data, { force: true, recursive: true });
  });
  const ready = await Promise.race([
    once(proc.stdout, 'data').then(([value]) => value.toString()),
    once(proc, 'exit').then(() => { throw new Error(errors); }),
  ]);
  assert.match(ready, /Ritmo Personal em/);

  const password = 'senha-ficticia-longa';
  const invite = email => {
    const href = execFileSync(process.execPath, ['scripts/convite.mjs', '--email', email], { env, encoding: 'utf8' }).trim();
    return new URL(href);
  };
  const request = (path, options = {}) => fetch(new URL(path, origin), { redirect: 'manual', ...options });
  const fromSetCookie = response => response.headers.get('set-cookie').split(';')[0];
  const submit = (path, fields, headers = { Origin: origin }) =>
    request(path, { method: 'POST', headers, body: new URLSearchParams(fields) });
  const getProfile = cookie => request('/api/perfil', { headers: { Cookie: cookie } });
  const setProfile = (cookie, values, requestOrigin = origin) => request('/api/perfil', {
    method: 'PUT', headers: { Cookie: cookie, Origin: requestOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  });

  const loginPage = await request('/');
  assert.equal(loginPage.headers.get('referrer-policy'), 'strict-origin');
  assert.match(await loginPage.text(), /O cadastro está disponível por convite/);
  assert.equal((await request('/api/perfil')).status, 401);
  assert.equal((await submit('/convite', { token: 'invalido', password })).status, 410);

  const old = invite('ana@example.test');
  const a = invite('ana@example.test');
  assert.equal((await request(old)).status, 410);
  assert.match(await (await request(a)).text(), /ana@example.test/);
  const token = a.searchParams.get('token');
  const claims = await Promise.all([submit('/convite', { token, password }), submit('/convite', { token, password })]);
  assert.deepEqual(claims.map(response => response.status).sort(), [303, 410]);
  const first = claims.find(response => response.status === 303);
  assert.match(first.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const firstCookie = fromSetCookie(first);
  assert.match(await (await request('/', { headers: { Cookie: firstCookie } })).text(), /Carregando seu perfil/);
  assert.equal((await request(a)).status, 410);

  const b = invite('bruno@example.test');
  const second = await submit('/convite', { token: b.searchParams.get('token'), password });
  const secondCookie = fromSetCookie(second);
  const ana = { ...DEFAULTS, name: 'Ana', adult: true, diet: 'vegan' };
  const bruno = { ...DEFAULTS, name: 'Bruno', adult: true, cardio: 'bike', days: '5' };
  assert.equal((await setProfile(firstCookie, { ...ana, adult: false })).status, 422);
  assert.equal((await setProfile(firstCookie, ana, 'https://other.example')).status, 403);
  assert.equal((await setProfile(firstCookie, ana)).status, 200);
  const resultA = await (await getProfile(firstCookie)).json();
  const resultB = await (await getProfile(secondCookie)).json();
  assert.deepEqual(resultA.profile, ana);
  assert.equal(resultB.profile, null);
  assert.notEqual(resultA.account, resultB.account);
  assert.equal((await setProfile(secondCookie, bruno)).status, 200);
  assert.deepEqual((await (await getProfile(secondCookie)).json()).profile, bruno);

  assert.equal((await submit('/sair', {}, { Origin: origin, Cookie: firstCookie })).status, 303);
  assert.equal((await getProfile(firstCookie)).status, 401);
  assert.equal((await submit('/entrar', { email: 'ana@example.test', password: 'incorreta' })).status, 401);
  const signedIn = await submit('/entrar', { email: 'ANA@example.test', password });
  assert.equal(signedIn.status, 303);
  assert.deepEqual((await (await getProfile(fromSetCookie(signedIn))).json()).profile, ana);

  assert.match(await (await request('/recuperar-senha')).text(), /Peça um link de recuperação a quem enviou seu convite/);
  const recover = email => new URL(execFileSync(process.execPath,
    ['scripts/recuperar.mjs', '--email', email], { env, encoding: 'utf8' }).trim());
  const expired = recover('ana@example.test');
  const db = openDatabase(data);
  try {
    db.prepare('UPDATE password_resets SET expires = ? WHERE token = ?')
      .run(Date.now() - 1, hashToken(expired.searchParams.get('token')));
  } finally { db.close(); }
  assert.equal((await request(expired)).status, 410);

  const replaced = recover('ana@example.test');
  const link = recover('ana@example.test');
  assert.equal((await request(replaced)).status, 410);
  const resetToken = link.searchParams.get('token');
  assert.match(await (await request(link)).text(), /Crie uma nova senha/);
  const newPassword = 'outra-senha-ficticia';
  const reset = { token: resetToken, password: newPassword, confirmation: newPassword };
  assert.equal((await submit('/redefinir-senha', {...reset, confirmation:'incorreta'})).status, 422);
  assert.equal((await submit('/redefinir-senha', reset, { Origin: 'https://outro.example' })).status, 403);
  const attempts = await Promise.all([
    submit('/redefinir-senha', reset),
    submit('/redefinir-senha', reset),
  ]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [303, 410]);
  assert.equal((await request(link)).status, 410);
  assert.equal((await getProfile(fromSetCookie(signedIn))).status, 401);
  assert.equal((await getProfile(secondCookie)).status, 200);
  assert.equal((await submit('/entrar', { email: 'ana@example.test', password })).status, 401);
  const signedInAfterReset = await submit('/entrar', { email: 'ana@example.test', password: newPassword });
  assert.equal(signedInAfterReset.status, 303);
  assert.deepEqual((await (await getProfile(fromSetCookie(signedInAfterReset))).json()).profile, ana);
  assert.match(await (await request('/?senha=atualizada')).text(), /Senha atualizada/);

  const adminOptions = { Origin: origin, Accept: 'application/json' };
  assert.equal((await submit('/admin/convites', {}, adminOptions)).status, 403);
  assert.equal((await submit('/admin/convites', {}, {...adminOptions, Cookie: secondCookie})).status, 403);
  const setup = new URL(execFileSync(process.execPath, ['scripts/admin.mjs'], { env, encoding: 'utf8' }).trim());
  assert.match(await (await request(setup)).text(), /Crie sua conta de administrador/);
  const adminFields = { token: setup.searchParams.get('token'), email: 'gestor@example.test', password };
  for (const headers of [
    { Origin: 'null' },
    { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' },
    { Origin: 'null', 'Sec-Fetch-Site': 'same-site' },
    { Origin: 'https://outro.example', 'Sec-Fetch-Site': 'same-origin' },
    { Referer: 'https://outro.example/formulario' },
  ]) {
    assert.equal((await submit(setup.pathname, adminFields, headers)).status, 403);
  }
  assert.equal((await submit(setup.pathname, {}, { Referer: origin + '/' })).status, 410);
  const adminResult = await submit(setup.pathname, adminFields, {
    Origin: 'null', 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Mode': 'navigate',
  });
  assert.equal(adminResult.status, 303);
  assert.equal(adminResult.headers.get('location'), '/admin');
  const adminCookie = fromSetCookie(adminResult);
  assert.equal((await request(setup)).status, 410);
  assert.equal((await (await getProfile(adminCookie)).json()).admin, true);
  assert.equal((await (await getProfile(secondCookie)).json()).admin, false);
  assert.match(await (await request('/admin', { headers: { Cookie: adminCookie } })).text(), /Copiar link/);

  const adminHeaders = {...adminOptions, Cookie: adminCookie};
  assert.equal((await submit('/admin/convites', {email:'ruim'}, adminHeaders)).status, 422);
  const generated = await submit('/admin/convites', {}, adminHeaders);
  assert.equal(generated.status, 201);
  const unbound = new URL((await generated.json()).link);
  assert.equal(unbound.origin, origin);
  assert.match(await (await request(unbound)).text(), /name="email"/);
  const unboundToken = unbound.searchParams.get('token');
  assert.equal((await submit('/convite', {token:unboundToken, password})).status, 422);
  assert.equal((await submit('/convite', {token:unboundToken, email:'ana@example.test', password})).status, 409);
  const guest = await submit('/convite', {token:unboundToken, email:'convidado@example.test', password});
  assert.equal(guest.status, 303);
  assert.equal((await request(unbound)).status, 410);
  assert.equal((await submit('/admin/convites', {}, {...adminOptions, Cookie:fromSetCookie(guest)})).status, 403);
  const bound = await submit('/admin/convites', {email:'alguem@example.test'}, adminHeaders);
  assert.equal(bound.status, 201);
  assert.match(await (await request((await bound.json()).link)).text(), /alguem@example.test/);
  const avatarResponse = await request('/ritmo-avatares.js');
  assert.equal(avatarResponse.status, 200);
  assert.match(avatarResponse.headers.get('content-security-policy'), /connect-src 'self' blob:/);
  assert.ok((await avatarResponse.text()).includes('window.RITMO_AVATARS'));
  const lose = { ...bruno, goal: 'lose', heightCm: '175', initialWeightKg: '90,5', lossKg: '7,5' };
  assert.equal((await setProfile(secondCookie, { ...lose, lossKg: '45' })).status, 422);
  assert.equal((await setProfile(secondCookie, lose)).status, 200);
  assert.deepEqual((await (await getProfile(secondCookie)).json()).profile,
    { ...lose, heightCm: 175, initialWeightKg: 90.5, lossKg: 7.5 });
});
