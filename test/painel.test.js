import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULTS } from '../app/personalizacao.js';
import { openDatabase } from '../server/db.js';
import { ONLINE_MS, dashboard, dayKey, periodFor, touchActivity } from '../server/painel.js';

test('dia de uso no horário de Brasília e validação do período', () => {
  // 02:30 UTC de 2 de março ainda é 1º de março em Brasília (UTC−3).
  const now = Date.parse('2026-03-02T02:30:00Z');
  assert.equal(dayKey(now), '2026-03-01');
  assert.deepEqual(periodFor(null, null, now), { from: '2026-02-23', to: '2026-03-01' });
  assert.deepEqual(periodFor('2026-02-01', '2026-02-28', now), { from: '2026-02-01', to: '2026-02-28' });
  assert.ok(periodFor('2026-02-29', '2026-03-01', now).error);
  assert.ok(periodFor('2026-03-02', '2026-03-01', now).error);
  assert.ok(periodFor('2025-01-01', '2026-03-01', now).error);
  assert.ok(periodFor('01/03/2026', '2026-03-01', now).error);
});

test('atividade, contadores e conta antiga sem data de cadastro', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ritmo-painel-'));
  const db = openDatabase(dir);
  t.after(async () => { db.close(); await rm(dir, { recursive: true, force: true }); });
  const day = Date.parse('2026-03-10T15:00:00Z');
  const add = (id, created) => db.prepare('INSERT INTO users (id, email, password, created) VALUES (?, ?, ?, ?)')
    .run(id, id + '@example.test', 'x', created);
  add('ana', day - 5 * 86_400_000);
  add('bia', null);
  add('gestor', day - 40 * 86_400_000);
  add('caio', day - 86_400_000);
  db.prepare('INSERT INTO admins VALUES (?)').run('gestor');
  db.prepare('INSERT INTO profiles VALUES (?, ?)').run('ana', JSON.stringify({ ...DEFAULTS, name: 'Ana', adult: true, sex: 'female' }));

  touchActivity(db, 'ana', day - 3 * 86_400_000);
  touchActivity(db, 'ana', day - 30_000);
  touchActivity(db, 'ana', day - 25_000); // 5 s depois do anterior: ignorado (menos de 20 s)
  touchActivity(db, 'bia', day - 2 * ONLINE_MS);
  touchActivity(db, 'gestor', day);
  assert.equal(db.prepare('SELECT last_seen FROM users WHERE id = ?').get('ana').last_seen, day - 30_000);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM activity WHERE user_id = 'ana'").get().n, 2);

  const panel = dashboard(db, { from: '2026-03-04', to: '2026-03-10' }, day);
  assert.deepEqual(panel.totals, { registered: 3, newInPeriod: 2, activeInPeriod: 2, online: 1 });
  const ana = panel.users.find(user => user.email === 'ana@example.test');
  assert.deepEqual([ana.online, ana.periodDays, ana.totalDays, ana.name, ana.sex, ana.screening], [true, 2, 2, 'Ana', 'Feminino', 'Não respondida']);
  const bia = panel.users.find(user => user.email === 'bia@example.test');
  assert.deepEqual([bia.online, bia.created, bia.profile], [false, null, false]);
  assert.equal(panel.users.find(user => user.email === 'caio@example.test').lastSeen, null);
  assert.equal(dashboard(db, { from: '2026-03-10', to: '2026-03-10' }, day).totals.activeInPeriod, 2);
  assert.equal(dashboard(db, { from: '2026-03-07', to: '2026-03-07' }, day).totals.activeInPeriod, 1);
});
