import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { request as rawRequest } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// Testes de segurança de ponta a ponta: XSS, controle de acesso, CSRF, caminhos, cabeçalhos, sessão e força bruta.
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

test('segurança: ataques comuns são bloqueados', { timeout: 30_000 }, async t => {
  const data = await mkdtemp(join(tmpdir(), 'ritmo-seg-'));
  const port = await freePort(), origin = 'http://127.0.0.1:' + port;
  const env = { ...process.env, PORT: String(port), APP_URL: origin, DATA_DIR: data, HOST: '127.0.0.1' };
  const proc = spawn(process.execPath, ['server/index.js'], { env });
  t.after(async () => {
    if (proc.exitCode === null && proc.signalCode === null) { proc.kill(); await once(proc, 'exit'); }
    await rm(data, { force: true, recursive: true });
  });
  await once(proc.stdout, 'data');
  const check = (name, ok, detail = '') => assert.ok(ok, name + (detail === '' ? '' : ' (' + detail + ')'));
  const req = (path, o = {}) => fetch(origin + path, { redirect: 'manual', ...o });
  const pw = () => randomBytes(18).toString('base64url');
  async function signup(email) {
    const link = new URL(execFileSync(process.execPath, ['scripts/convite.mjs', '--email', email], { env, encoding: 'utf8' }).trim());
    const password = pw();
    const r = await req('/convite', { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ token: link.searchParams.get('token'), password, confirmation: password }) });
    return { cookie: r.headers.get('set-cookie').split(';')[0], password };
  }
  const u1 = await signup('ana@example.test');
  const u2 = await signup('bob@example.test');
  const setup = new URL(execFileSync(process.execPath, ['scripts/admin.mjs'], { env, encoding: 'utf8' }).trim());
  const apw = pw();
  const ar = await req(setup.pathname, { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ token: setup.searchParams.get('token'), email: 'adm@example.test', password: apw, confirmation: apw }) });
  const admin = ar.headers.get('set-cookie').split(';')[0];
  const json = (cookie, body, method = 'PUT', path = '/api/perfil', o = origin) => req(path, { method, headers: { Cookie: cookie, Origin: o, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const base = { name: 'Ana', goal: 'routine', level: 'starter', days: '3', minutes: '25', equipment: 'body', cardio: ['outdoor'], diet: 'mixed', kitchen: 'quick', adult: true };
  
  // XSS e injeção na planilha: o nome é aceito como texto
  const xss = '<img src=x onerror=alert(1)>';
  check('Nome com HTML é salvo como texto (renderização testada no navegador)', (await json(u1.cookie, { ...base, name: xss })).status === 200);
  check('Nome com fórmula de planilha aceito (CSV neutraliza)', (await json(u2.cookie, { ...base, name: '=HYPERLINK("http://x")' })).status === 200);
  check('Nome acima de 45 caracteres recusado', (await json(u2.cookie, { ...base, name: 'x'.repeat(46) })).status === 422);
  check('Campo de escolha fora da lista recusado', (await json(u2.cookie, { ...base, goal: 'hack' })).status === 422);
  check('Protótipo poluído não passa', (await req('/api/perfil', { method: 'PUT', headers: { Cookie: u2.cookie, Origin: origin, 'Content-Type': 'application/json' }, body: '{"__proto__":{"admin":true},' + JSON.stringify(base).slice(1) })).status === 200 &&
    (await (await req('/api/perfil', { headers: { Cookie: u2.cookie } })).json()).admin === false);
  
  // Controle de acesso
  for (const [path, cookie, who] of [['/admin', '', 'anônimo'], ['/admin', u1.cookie, 'usuário'], ['/admin/api/painel', '', 'anônimo'], ['/admin/api/painel', u1.cookie, 'usuário']]) {
    const r = await req(path, { headers: cookie ? { Cookie: cookie } : {} });
    check('Painel bloqueado para ' + who + ' (' + path + ')', r.status === 403, r.status);
  }
  const panel = await (await req('/admin/api/painel', { headers: { Cookie: admin } })).json();
  const leaked = JSON.stringify(panel).match(/password|token|"id"|scrypt|[0-9a-f]{32}:/i);
  check('API do painel não expõe senha, token ou id interno', !leaked, leaked?.[0] || '');
  check('Cookie forjado não abre o painel', (await req('/admin/api/painel', { headers: { Cookie: 'ritmo=' + 'A'.repeat(43) } })).status === 403);
  
  // Injeção nos parâmetros de data
  for (const v of ["2026-01-01' OR 1=1--", '2026-01-01%00', '9999-99-99', '<script>']) {
    const r = await req('/admin/api/painel?de=' + encodeURIComponent(v) + '&ate=2026-12-01', { headers: { Cookie: admin } });
    check('Data inválida recusada: ' + v, r.status === 422, r.status);
  }
  
  // CSRF: pedidos de outra origem
  const evil = 'https://evil.example';
  check('CSRF presença bloqueado', (await req('/api/presenca', { method: 'POST', headers: { Cookie: u1.cookie, Origin: evil } })).status === 403);
  check('CSRF convites bloqueado', (await req('/admin/convites', { method: 'POST', headers: { Cookie: admin, Origin: evil, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=' })).status === 403);
  check('CSRF perfil bloqueado', (await json(u1.cookie, base, 'PUT', '/api/perfil', evil)).status === 403);
  check('CSRF com Sec-Fetch-Site cross-site bloqueado', (await req('/api/presenca', { method: 'POST', headers: { Cookie: u1.cookie, 'Sec-Fetch-Site': 'cross-site' } })).status === 403);
  check('CSRF sem Origin nem Referer bloqueado', (await req('/api/presenca', { method: 'POST', headers: { Cookie: u1.cookie } })).status === 403);
  check('CSRF excluir conta bloqueado', (await json(u1.cookie, { password: u1.password }, 'POST', '/api/conta/excluir', evil)).status === 403);
  
  // Arquivos e caminhos
  for (const p of ['/../server/index.js', '/%2e%2e/server/db.js', '/app/../package.json', '/.env', '/data/ritmo.sqlite', '/vendor/../../server/pages.js', '/server/index.js']) {
    const r = await new Promise(res => rawRequest({ host: '127.0.0.1', port, path: p }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ status: x.statusCode, body: b })); }).end());
    check('Caminho bloqueado: ' + p, r.status === 404 && !/import |sqlite|SMTP/i.test(r.body), r.status);
  }
  
  // Cabeçalhos
  const h = (await req('/', {})).headers;
  check('CSP sem unsafe-eval e com frame-ancestors none', /frame-ancestors 'none'/.test(h.get('content-security-policy')) && !/unsafe-eval/.test(h.get('content-security-policy')));
  check('nosniff, COOP e Referrer-Policy', h.get('x-content-type-options') === 'nosniff' && h.get('cross-origin-opener-policy') === 'same-origin' && !!h.get('referrer-policy'));
  check('Sem cabeçalho X-Powered-By/Server revelando versão', !h.get('x-powered-by') && !h.get('server'));
  check('Páginas não ficam em cache', /no-store/.test(h.get('cache-control')));
  check('Cookie HttpOnly e SameSite', /HttpOnly/.test(ar.headers.get('set-cookie')) && /SameSite=Lax/.test(ar.headers.get('set-cookie')));
  
  // Corpo grande e métodos
  check('Corpo acima de 8 KB recusado', (await json(u1.cookie, { ...base, name: 'x'.repeat(9000) })).status === 413);
  check('Método DELETE no perfil recusado', (await req('/api/perfil', { method: 'DELETE', headers: { Cookie: u1.cookie, Origin: origin } })).status === 405);
  check('JSON malformado não derruba o servidor', (await req('/api/perfil', { method: 'PUT', headers: { Cookie: u1.cookie, Origin: origin, 'Content-Type': 'application/json' }, body: '{"name":' })).status === 400);
  
  // Sessão
  const logout = await req('/sair', { method: 'POST', headers: { Cookie: u2.cookie, Origin: origin } });
  check('Sair invalida a sessão no servidor', logout.status === 303 && (await req('/api/perfil', { headers: { Cookie: u2.cookie } })).status === 401);
  check('Presença sem sessão recusada', (await req('/api/presenca', { method: 'POST', headers: { Origin: origin } })).status === 401);
  
  // Força bruta no login
  let last;
  for (let i = 0; i < 14; i++) last = await req('/entrar', { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ email: 'ana@example.test', password: 'errada' + i }) });
  check('Força bruta no login limitada (429 após 12 erros)', last.status === 429, last.status);
  check('Login errado não revela se o e-mail existe', (await (await req('/entrar', { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ email: 'naoexiste@example.test', password: 'x' }) })).text()).includes('E-mail ou senha inválidos'));
  
  // Enumeração de convites
  check('Convite com token inventado recusado', (await req('/convite?token=' + 'a'.repeat(43))).status === 410);
  
  // Escrita excessiva: muitas presenças seguidas gravam uma vez só
  const before = Date.now();
  for (let i = 0; i < 30; i++) await req('/api/presenca', { method: 'POST', headers: { Cookie: u1.cookie, Origin: origin } });
  check('30 presenças seguidas respondem rápido (' + (Date.now() - before) + ' ms)', Date.now() - before < 3000);
});
