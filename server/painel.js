import { BODY, CARDIO, CHOICES, normalizeProfile, screeningStatus } from '../app/personalizacao.js';

// Os dias de uso são contados no horário de Brasília.
export const TIME_ZONE = 'America/Sao_Paulo';
// O app aberto e visível avisa o servidor a cada 30 s; quem avisou no último 1,5 min está "usando agora".
export const ONLINE_MS = 90_000;
const TOUCH_MS = 20_000;
const MAX_DAYS = 366;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayKey = (time = Date.now()) => dayFormat.format(time);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayIndex = key => {
  if (typeof key !== 'string' || !ISO.test(key)) return NaN;
  const time = Date.parse(key + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === key ? time / 86_400_000 : NaN;
};
const shiftDay = (key, days) => new Date((dayIndex(key) + days) * 86_400_000).toISOString().slice(0, 10);

// Grava no máximo uma vez a cada 20 s por conta: o último acesso e o dia de uso.
export function touchActivity(db, userId, now = Date.now()) {
  if (!userId) return;
  const { changes } = db.prepare('UPDATE users SET last_seen = ? WHERE id = ? AND (last_seen IS NULL OR last_seen < ?)')
    .run(now, userId, now - TOUCH_MS);
  if (changes) db.prepare('INSERT OR IGNORE INTO activity VALUES (?, ?)').run(userId, dayKey(now));
}

export function periodFor(from, to, now = Date.now()) {
  const today = dayKey(now);
  if (!from && !to) return { from: shiftDay(today, -6), to: today };
  if (!Number.isFinite(dayIndex(from)) || !Number.isFinite(dayIndex(to))) {
    return { error: 'Informe as datas do período no formato dia, mês e ano.' };
  }
  if (dayIndex(from) > dayIndex(to)) return { error: 'A data inicial deve vir antes da data final.' };
  if (dayIndex(to) - dayIndex(from) + 1 > MAX_DAYS) return { error: 'Escolha um período de até 366 dias.' };
  return { from, to };
}

const SCREENING = {
  pending: 'Não respondida', clear: 'Liberado', cleared: 'Liberado pelo médico', pregnant: 'Gestação ou pós-parto',
  caution: 'Procurar avaliação médica', supervised: 'Só com supervisão médica',
};
const label = (map, value) => (value == null ? '' : map[value] ?? '');

function profileColumns(raw, today) {
  let profile = null;
  try { profile = raw ? normalizeProfile(JSON.parse(raw)) : null; } catch {}
  if (!profile) return { profile: false };
  const screening = screeningStatus(profile, today);
  return {
    profile: true,
    name: profile.name,
    goal: label(CHOICES.goal, profile.goal),
    level: label(CHOICES.level, profile.level),
    days: label(CHOICES.days, profile.days),
    minutes: label(CHOICES.minutes, profile.minutes),
    equipment: label(CHOICES.equipment, profile.equipment),
    cardio: profile.cardio.map(value => CARDIO[value]).join(', '),
    diet: label(CHOICES.diet, profile.diet),
    kitchen: label(CHOICES.kitchen, profile.kitchen),
    sex: label(BODY.sex, profile.sex),
    age: profile.age ?? null,
    activity: label(BODY.activity, profile.activity),
    heightCm: profile.heightCm ?? null,
    initialWeightKg: profile.initialWeightKg ?? null,
    lossKg: profile.lossKg ?? null,
    waistCm: profile.waistCm ?? null,
    screening: SCREENING[screening.key] + (screening.expired ? ' (vencida)' : ''),
    screeningDate: screening.date ?? '',
  };
}

export function dashboard(db, { from, to }, now = Date.now()) {
  const today = dayKey(now);
  const active = new Map(db.prepare('SELECT user_id, COUNT(*) AS days FROM activity WHERE day BETWEEN ? AND ? GROUP BY user_id')
    .all(from, to).map(row => [row.user_id, row.days]));
  const rows = db.prepare(`
    SELECT users.id, users.email, users.created, users.last_seen,
      EXISTS (SELECT 1 FROM admins WHERE admins.user_id = users.id) AS admin,
      (SELECT COUNT(*) FROM sessions WHERE sessions.user_id = users.id AND sessions.expires > ?) AS sessions,
      (SELECT COUNT(*) FROM activity WHERE activity.user_id = users.id) AS totalDays,
      profiles.preferences
    FROM users LEFT JOIN profiles ON profiles.user_id = users.id
    ORDER BY users.last_seen IS NULL, users.last_seen DESC, users.email
  `).all(now);
  const users = rows.map(row => ({
    email: row.email,
    admin: Boolean(row.admin),
    created: row.created ?? null,
    lastSeen: row.last_seen ?? null,
    online: Boolean(row.last_seen && now - row.last_seen <= ONLINE_MS),
    sessions: row.sessions,
    periodDays: active.get(row.id) ?? 0,
    totalDays: row.totalDays,
    ...profileColumns(row.preferences, today),
  }));
  // Os contadores mostram só participantes; contas de administração aparecem na tabela, mas não entram nos números.
  const members = users.filter(user => !user.admin);
  const since = db.prepare('SELECT MIN(day) AS day FROM activity').get().day;
  return {
    from, to, today, now, onlineMs: ONLINE_MS, trackingSince: since ?? null,
    totals: {
      registered: members.length,
      newInPeriod: members.filter(user => user.created && dayKey(user.created) >= from && dayKey(user.created) <= to).length,
      activeInPeriod: members.filter(user => user.periodDays > 0).length,
      online: members.filter(user => user.online).length,
    },
    users,
  };
}
