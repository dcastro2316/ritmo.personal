const form = document.querySelector('#invite-form');
const field = document.querySelector('#invite-link');
const result = document.querySelector('#invite-result');
const status = document.querySelector('#invite-status');

const buttons = [...form.querySelectorAll('button[type="submit"]')];
const email = form.querySelector('input[name="email"]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const sending = event.submitter?.name === 'send';
  if (sending && !email.value.trim()) {
    status.textContent = 'Informe o e-mail do convidado para enviar o convite.';
    email.focus();
    return;
  }
  const fields = new FormData(form);
  if (sending) fields.set('send', '1');
  buttons.forEach(button => { button.disabled = true; });
  result.hidden = true;
  field.value = '';
  status.textContent = '';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      body: new URLSearchParams(fields),
      headers: { Accept: 'application/json' },
    });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = data.error;
      return;
    }
    field.value = data.link;
    result.hidden = false;
    if (data.sent) {
      status.textContent = 'Convite enviado para ' + data.sent + '. O link vale por 72 horas.';
      email.value = '';
      return;
    }
    field.focus();
    field.select();
    status.textContent = data.warning || 'Convite gerado. O link vale por 72 horas.';
  } catch {
    status.textContent = 'Não foi possível gerar o convite. Tente novamente.';
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
});

document.querySelector('#copy-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = 'Link copiado. Cole na conversa do WhatsApp.';
  } catch {
    field.focus();
    field.select();
    status.textContent = 'O link foi selecionado. Use o comando de copiar do seu aparelho.';
  }
});

// ---- Painel: contadores, período e tabela de usuários ----
const TZ = 'America/Sao_Paulo';
const $ = selector => document.querySelector(selector);
const periodForm = $('#period-form');
const panelStatus = $('#panel-status');
const table = $('#users-table');
const filter = $('#user-filter');
const number = new Intl.NumberFormat('pt-BR');
const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });
const dayKey = time => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(time);
const shiftDay = (key, days) => new Date(Date.parse(key + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
const showDay = key => key ? dateOnly.format(new Date(key + 'T12:00:00Z')) : '';
const kg = value => value == null ? '' : number.format(value) + ' kg';
const cm = value => value == null ? '' : number.format(value) + ' cm';

function ago(time, now) {
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return 'há ' + minutes + ' min';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return 'há ' + hours + ' h';
  const days = Math.round(hours / 24);
  return 'há ' + days + (days === 1 ? ' dia' : ' dias');
}

// [título, campo, tipo]: o tipo controla alinhamento, ordenação e formato.
const COLUMNS = [
  ['Nome', 'name'], ['E-mail', 'email'], ['Situação', 'online', 'status'], ['Último acesso', 'lastSeen', 'time'],
  ['Cadastro', 'created', 'time'], ['Dias de uso no período', 'periodDays', 'num'], ['Dias de uso (total)', 'totalDays', 'num'],
  ['Sessões abertas', 'sessions', 'num'], ['Objetivo', 'goal'], ['Nível', 'level'], ['Frequência', 'days'], ['Duração', 'minutes'],
  ['Equipamento', 'equipment'], ['Aeróbico', 'cardio'], ['Alimentação', 'diet'], ['Cozinha', 'kitchen'], ['Sexo', 'sex'],
  ['Idade', 'age', 'num'], ['Altura', 'heightCm', 'cm'], ['Peso inicial', 'initialWeightKg', 'kg'], ['Quer perder', 'lossKg', 'kg'],
  ['Cintura', 'waistCm', 'cm'], ['Rotina diária', 'activity'], ['Triagem de saúde', 'screening'], ['Data da triagem', 'screeningDate', 'day'],
];
const numeric = new Set(['num', 'time', 'kg', 'cm', 'status']);

let data = null;
let sort = { key: 'lastSeen', dir: -1 };

function text(user, [, key, type], forFile = false) {
  const value = user[key];
  if (key === 'name') return value || (user.admin ? 'Conta de administração' : user.profile ? '' : 'Perfil não preenchido');
  if (type === 'status') return user.admin ? 'Administração' : value ? 'Usando agora' : '';
  if (type === 'time') return value ? dateTime.format(value) + (key === 'lastSeen' && !forFile ? ' · ' + ago(value, data.now) : '') : (key === 'created' ? 'Antes do registro' : 'Sem acesso registrado');
  if (type === 'kg') return kg(value);
  if (type === 'cm') return cm(value);
  if (type === 'day') return showDay(value);
  if (type === 'num') return value == null ? '' : number.format(value);
  return value ?? '';
}

function sortValue(user, key) {
  if (key === 'online') return user.admin ? -1 : user.online ? 1 : 0;
  const value = user[key];
  return value ?? (typeof value === 'number' ? 0 : '');
}

function renderHead() {
  const row = document.createElement('tr');
  for (const column of COLUMNS) {
    const th = document.createElement('th');
    th.scope = 'col';
    if (numeric.has(column[2]) && column[2] !== 'status') th.className = 'num';
    if (sort.key === column[1]) th.setAttribute('aria-sort', sort.dir > 0 ? 'ascending' : 'descending');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = column[0];
    button.addEventListener('click', () => {
      sort = sort.key === column[1] ? { key: column[1], dir: -sort.dir } : { key: column[1], dir: numeric.has(column[2]) ? -1 : 1 };
      renderTable();
    });
    th.append(button);
    row.append(th);
  }
  table.tHead.replaceChildren(row);
}

function visibleUsers() {
  const query = filter.value.trim().toLocaleLowerCase('pt-BR');
  const users = query
    ? data.users.filter(user => (user.name || '').toLocaleLowerCase('pt-BR').includes(query) || user.email.includes(query))
    : data.users;
  return users.toSorted((a, b) => {
    const x = sortValue(a, sort.key), y = sortValue(b, sort.key);
    const missing = (x === '' || x == null) - (y === '' || y == null);
    if (missing) return missing;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR')) * sort.dir;
  });
}

function renderTable() {
  if (!data) return;
  renderHead();
  const users = visibleUsers();
  const rows = users.map(user => {
    const row = document.createElement('tr');
    for (const column of COLUMNS) {
      const cell = document.createElement(column[1] === 'name' ? 'th' : 'td');
      if (column[1] === 'name') cell.scope = 'row';
      if (numeric.has(column[2]) && column[2] !== 'status') cell.className = 'num';
      const value = text(user, column);
      if (column[2] === 'status' && value) {
        const badge = document.createElement('span');
        badge.className = 'badge ' + (user.admin ? 'admin' : 'on');
        badge.textContent = value;
        cell.append(badge);
      } else {
        cell.textContent = value;
        if ((column[1] === 'name' && !user.name) || (column[2] === 'time' && !user[column[1]])) cell.classList.add('muted');
      }
      row.append(cell);
    }
    return row;
  });
  table.tBodies[0].replaceChildren(...rows);
  $('#users-caption').textContent = users.length === data.users.length
    ? number.format(users.length) + (users.length === 1 ? ' conta' : ' contas') + '.'
    : number.format(users.length) + ' de ' + number.format(data.users.length) + ' contas.';
}

function renderStats() {
  const { totals, from, to, trackingSince } = data;
  $('#stat-registered').textContent = number.format(totals.registered);
  $('#stat-new').textContent = number.format(totals.newInPeriod) + (totals.newInPeriod === 1 ? ' novo cadastro' : ' novos cadastros') + ' no período.';
  $('#stat-period').textContent = number.format(totals.activeInPeriod);
  $('#stat-range').textContent = (from === to ? 'Em ' + showDay(from) : 'De ' + showDay(from) + ' a ' + showDay(to)) + '.' +
    (trackingSince && trackingSince > from ? ' O uso é registrado desde ' + showDay(trackingSince) + '.' : '') +
    (trackingSince ? '' : ' O registro de uso começa a partir de agora.');
  $('#stat-online').textContent = number.format(totals.online);
}

function syncChips() {
  const { de, ate } = periodForm.elements;
  const today = dayKey(Date.now());
  periodForm.querySelectorAll('[data-range]').forEach(chip => {
    chip.setAttribute('aria-pressed', String(ate.value === today && de.value === shiftDay(today, -Number(chip.dataset.range))));
  });
}

let loading = 0;
async function load({ quiet = false } = {}) {
  const { de, ate } = periodForm.elements;
  const seq = ++loading;
  if (!quiet) panelStatus.textContent = 'Carregando…';
  try {
    const response = await fetch('/admin/api/painel?' + new URLSearchParams({ de: de.value, ate: ate.value }), { cache: 'no-store' });
    const body = await response.json();
    if (seq !== loading) return;
    if (!response.ok) {
      panelStatus.textContent = body.error || 'Não foi possível carregar o painel.';
      return;
    }
    data = body;
    renderStats();
    renderTable();
    panelStatus.textContent = 'Atualizado às ' + new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, timeStyle: 'medium' }).format(data.now) + '.';
  } catch {
    if (seq === loading) panelStatus.textContent = 'Sem conexão com o servidor. Tentando de novo em 30 s.';
  }
}

function setRange(days) {
  const today = dayKey(Date.now());
  periodForm.elements.ate.value = today;
  periodForm.elements.de.value = shiftDay(today, -days);
  syncChips();
  load();
}

periodForm.addEventListener('submit', event => {
  event.preventDefault();
  syncChips();
  load();
});
periodForm.querySelectorAll('[data-range]').forEach(chip => chip.addEventListener('click', () => setRange(Number(chip.dataset.range))));
filter.addEventListener('input', renderTable);

// Planilha com ";" e BOM, como o Excel em português espera; células que começam com = + - @ viram texto.
$('#export-csv').addEventListener('click', () => {
  if (!data) return;
  const cell = value => {
    let textValue = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(textValue)) textValue = "'" + textValue;
    return /[;"\n\r]/.test(textValue) ? '"' + textValue.replaceAll('"', '""') + '"' : textValue;
  };
  const lines = [COLUMNS.map(column => cell(column[0])).join(';'),
    ...visibleUsers().map(user => COLUMNS.map(column => cell(text(user, column, true))).join(';'))];
  const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'ritmo-usuarios-' + dayKey(Date.now()) + '.csv' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Atualiza a cada 30 s com a aba visível, e na hora em que o administrador volta para ela.
setInterval(() => { if (document.visibilityState === 'visible') load({ quiet: true }); }, 30_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load({ quiet: true }); });
setRange(6);
