export const SOURCES = {
  activity: 'https://www.who.int/publications/i/item/9789240015128',
  strength: 'https://pubmed.ncbi.nlm.nih.gov/41843416/',
  brasil: 'https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf/view',
  nutrition: 'https://www.who.int/health-topics/healthy-diet/',
  bmi: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight',
  weight: 'https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/programa-peso-saudavel/peso-saudavel/',
  protein: 'https://pubmed.ncbi.nlm.nih.gov/28698222/',
  proteinStand: 'https://pubmed.ncbi.nlm.nih.gov/28642676/',
  energy: 'https://pubmed.ncbi.nlm.nih.gov/2305711/',
  pace: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html',
  waist: 'https://pubmed.ncbi.nlm.nih.gov/22106927/',
  parq: 'https://eparmedx.com/',
  adjust: 'https://pubmed.ncbi.nlm.nih.gov/21872751/',
};

// Health screening based on the general questions of the PAR-Q+ (paraphrased; see eparmedx.com).
// A "yes" keeps the plan at light intensity until a doctor clears the person. Answers are reviewed every 12 months.
export const PARQ = [
  { id: 'heart', text: 'Algum médico já disse que você tem problema no coração ou pressão alta?' },
  { id: 'chest', text: 'Sente dor no peito em repouso, nas atividades do dia a dia ou ao fazer atividade física?' },
  { id: 'dizzy', text: 'Nos últimos 12 meses, perdeu o equilíbrio por tontura ou desmaiou?',
    hint: 'Responda não se a tontura veio só da respiração acelerada durante um exercício intenso.' },
  { id: 'chronic', text: 'Tem alguma outra doença crônica diagnosticada?', hint: 'Por exemplo, diabetes, asma, doença renal ou câncer.' },
  { id: 'medication', text: 'Toma remédios receitados para alguma doença crônica?' },
  { id: 'joints', text: 'Tem, ou teve nos últimos 12 meses, problema em ossos, articulações ou músculos que possa piorar com mais atividade física?',
    hint: 'Responda não se foi um problema antigo que hoje não limita a sua atividade.' },
  { id: 'supervised', text: 'Algum médico disse que você só deve fazer atividade física com supervisão médica?' },
];
export const SCREENING_DAYS = 365;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = key => {
  if (typeof key !== 'string' || !ISO.test(key)) return NaN;
  const [y, m, d] = key.split('-').map(Number);
  const time = Date.UTC(y, m - 1, d);
  return new Date(time).getUTCDate() === d && new Date(time).getUTCMonth() === m - 1 ? time / 86400000 : NaN;
};
const todayKey = () => new Date().toISOString().slice(0, 10);

export const CHOICES = {
  goal: {
    routine: 'Manter-me ativo',
    lose: 'Perder peso',
    gain: 'Ganhar massa muscular',
    strength: 'Ganhar força',
    cardio: 'Melhorar o fôlego',
  },
  level: { starter: 'Começando ou voltando', regular: 'Já treino regularmente' },
  days: {
    2: '2 dias · seg e qui', 3: '3 dias · seg, qua e sáb', 4: '4 dias · seg, qua, sex e dom',
    5: '5 dias · seg, ter, qui, sex e dom', 6: '6 dias · seg a sáb', 7: '7 dias · todos os dias',
  },
  minutes: {
    15: 'Até 15 min', 25: 'Até 25 min', 40: 'Até 40 min', 60: 'Até 60 min', 75: 'Até 75 min',
    90: 'Até 90 min', 105: 'Até 105 min', 120: 'Até 120 min',
  },
  equipment: { body: 'Peso do corpo e apoio firme', dumbbells: 'Tenho halteres' },
  diet: { mixed: 'Variada', vegetarian: 'Vegetariana com ovos e leite', vegan: 'Vegetal, sem ingredientes de origem animal' },
  kitchen: { quick: 'Montagem rápida', cook: 'Posso cozinhar na semana' },
};

// Several aerobic options can be combined; the plan rotates them across the week and splits long sessions.
export const CARDIO = { outdoor: 'Caminhada ao ar livre', treadmill: 'Esteira', bike: 'Bicicleta ergométrica', elliptical: 'Elíptico' };
const CARDIO_IDS = { outdoor: 'walkfree', treadmill: 'walk', bike: 'cycle', elliptical: 'elliptical' };

// Optional data used only to estimate energy and protein needs.
export const BODY = {
  sex: { female: 'Feminino', male: 'Masculino' },
  activity: {
    sedentary: 'Sentado a maior parte do dia',
    light: 'Em pé ou caminhando parte do dia',
    active: 'Trabalho físico ou muito movimento',
  },
};

export const DEFAULTS = {
  name: '', goal: 'routine', level: 'starter', days: '3', minutes: '25',
  equipment: 'body', cardio: ['outdoor'], diet: 'mixed', kitchen: 'quick', adult: false,
};

const roundKg = value => Math.round(value * 10) / 10;
const calculateBmi = (weightKg, heightCm) => weightKg / (heightCm / 100) ** 2;

export const cardioChoices = profile => {
  const list = (Array.isArray(profile?.cardio) ? profile.cardio : [profile?.cardio])
    .filter(value => typeof value === 'string' && Object.hasOwn(CARDIO, value));
  return list.length ? [...new Set(list)] : ['outdoor'];
};

// WHO adult BMI categories, with a tone for the colour cue and text that does not rely on colour.
export function bmiCategory(bmi) {
  if (!Number.isFinite(bmi)) return null;
  if (bmi < 18.5) return { key: 'under', tone: 'info', label: 'Abaixo do peso' };
  if (bmi < 25) return { key: 'normal', tone: 'ok', label: 'Peso adequado' };
  if (bmi < 30) return { key: 'over', tone: 'warn', label: 'Sobrepeso' };
  if (bmi < 35) return { key: 'obese1', tone: 'alert', label: 'Obesidade grau I' };
  if (bmi < 40) return { key: 'obese2', tone: 'danger', label: 'Obesidade grau II' };
  return { key: 'obese3', tone: 'danger', label: 'Obesidade grau III' };
}

function measure(value, min, max) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d{1,3}(?:[.,]\d)?$/.test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return number >= min && number <= max ? number : null;
}
const filled = value => typeof value === 'string' ? value.trim() !== '' : value != null;

export function measurementsFor(input) {
  const requiresMeasurements = input.goal === 'lose' || input.goal === 'gain';
  const hasMeasurements = [input.heightCm, input.initialWeightKg].some(filled);
  const values = {};
  if (filled(input.waistCm)) {
    const waistCm = measure(input.waistCm, 40, 250);
    if (waistCm === null) return { error: 'Informe a cintura em centímetros, entre 40 e 250, ou deixe o campo vazio.' };
    values.waistCm = waistCm;
  }
  if (!requiresMeasurements && !hasMeasurements) return { values };
  const heightCm = measure(input.heightCm, 100, 250);
  const initialWeightKg = measure(input.initialWeightKg, 25, 500);
  if (heightCm === null || initialWeightKg === null) {
    return { error: 'Informe a altura em centímetros e o peso inicial em quilos. Use até uma casa decimal.' };
  }
  Object.assign(values, { heightCm, initialWeightKg });
  if (input.goal === 'lose') {
    if (calculateBmi(initialWeightKg, heightCm) < 18.5) {
      return { error: 'O IMC inicial está abaixo da faixa de referência para adultos. Escolha outro objetivo e converse com um profissional de saúde antes de tentar perder peso.' };
    }
    const lossKg = measure(input.lossKg, 0.1, 475);
    if (lossKg === null) return { error: 'Informe quantos quilos quer perder, com até uma casa decimal.' };
    const targetKg = roundKg(initialWeightKg - lossKg);
    if (targetKg < 25 || calculateBmi(targetKg, heightCm) < 18.5) {
      return { error: 'Esse objetivo levaria o peso a uma faixa abaixo da referência para adultos. Reduza a quantidade indicada ou escolha outro objetivo.' };
    }
    values.lossKg = lossKg;
  }
  return { values };
}

export function weightSummary(profile) {
  const { initialWeightKg, heightCm, lossKg, goal } = profile;
  if (!Number.isFinite(initialWeightKg) || !Number.isFinite(heightCm)) return null;
  const bmi = calculateBmi(initialWeightKg, heightCm);
  const targetKg = goal === 'lose' ? roundKg(initialWeightKg - lossKg) : null;
  const initialMilestone = roundKg(initialWeightKg * 0.05);
  const firstLossKg = targetKg !== null && bmi >= 25 && lossKg > initialMilestone ? initialMilestone : null;
  const category = bmiCategory(bmi);
  // Gradual loss (about 0.5 to 1 kg a week, never above 1% of body weight) is easier to keep.
  let weeks = null;
  if (targetKg !== null) {
    const fast = Math.min(1, initialWeightKg * 0.01), slow = Math.min(0.5, fast / 2);
    weeks = [Math.max(1, Math.ceil(lossKg / fast)), Math.max(1, Math.ceil(lossKg / slow))];
  }
  const waistRatio = Number.isFinite(profile.waistCm) ? profile.waistCm / heightCm : null;
  return { bmi, category, targetKg, firstLossKg, firstTargetKg: firstLossKg === null ? null : roundKg(initialWeightKg - firstLossKg), weeks, waistRatio };
}

const round50 = value => Math.round(value / 50) * 50;

// Daily energy and protein estimate: Mifflin-St Jeor resting energy, a factor for daily activity
// and the planned training (about 3.5 net METs). Shown as an estimate with a ±10% margin.
export function energyEstimate(profile) {
  const { initialWeightKg: kg, heightCm: cm, sex, activity } = profile;
  const age = Number(profile.age);
  // The equation does not apply to pregnancy or the months after birth: prenatal care sets those needs.
  if (profile.screening?.pregnant) return null;
  if (!Number.isFinite(kg) || !Number.isFinite(cm) || !Object.hasOwn(BODY.sex, sex ?? '') ||
      !Object.hasOwn(BODY.activity, activity ?? '') || !Number.isInteger(age) || age < 18 || age > 100) return null;
  const resting = 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);
  const daily = { sedentary: 1.2, light: 1.3, active: 1.5 }[activity];
  const trainingHours = Number(profile.days) * Number(profile.minutes) / 60;
  const training = 3.5 * kg * trainingHours / 7;
  const maintain = resting * daily + training;
  const floor = sex === 'male' ? 1500 : 1200;
  let target = maintain;
  if (profile.goal === 'lose' && calculateBmi(kg, cm) >= 25) target = Math.max(floor, maintain - 500);
  else if (profile.goal === 'gain') target = maintain + 300;
  const bmi = calculateBmi(kg, cm);
  // Above BMI 30, protein is based on the weight at BMI 25 to avoid overestimating it.
  const referenceKg = bmi >= 30 ? 25 * (cm / 100) ** 2 : kg;
  const [low, high] = ['lose', 'gain', 'strength'].includes(profile.goal) ? [1.6, 2.0] : [1.4, 1.6];
  return {
    resting: round50(resting), maintain: round50(maintain), target: round50(target),
    range: [round50(target * 0.9), round50(target * 1.1)], floorApplied: target === floor && maintain - 500 < floor,
    protein: [Math.round(referenceKg * low), Math.round(referenceKg * high)], referenceKg: roundKg(referenceKg),
  };
}

// Validates the screening sent by the form. Absent screening is allowed for profiles created before it existed.
// Automatic calorie adjustment. Equations miss individual needs by about 10%, and the body adapts as weight
// changes (Hall et al., Lancet 2011), so the target follows the measured weight trend:
// at least 3 weigh-ins over 14 days, a linear trend, steps of 150 kcal, at most ±500 kcal in total,
// never below the usual minimum or (when losing) above maintenance, and never twice within 14 days.
export const ADJUST = { step: 150, cap: 500, days: 14, window: 28, weighIns: 3 };

const trend = points => {
  const xs = points.map(p => dayNumber(p.date)), ys = points.map(p => p.weight);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
  return sxx ? xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0) / sxx * 7 : 0;
};

export function energyAdjustment(profile, metrics, state, today = todayKey()) {
  const estimate = energyEstimate(profile);
  const goal = profile?.goal;
  if (!estimate || !(goal === 'gain' || goal === 'lose' && estimate.target < estimate.maintain)) return { status: 'off' };
  const current = state && state.goal === goal && Number.isFinite(dayNumber(state.since))
    ? state : { goal, since: today, offset: 0, history: [] };
  const floor = profile.sex === 'male' ? 1500 : 1200;
  const min = Math.max(-ADJUST.cap, (goal === 'lose' ? floor : estimate.maintain) - estimate.target);
  const max = Math.min(ADJUST.cap, goal === 'lose' ? estimate.maintain - estimate.target : ADJUST.cap);
  const offset = Math.min(max, Math.max(min, current.offset));
  const base = { estimate, offset, target: estimate.target + offset, state: current, history: current.history };
  const sorted = (Array.isArray(metrics) ? metrics : []).filter(m => Number.isFinite(dayNumber(m?.date)) && Number.isFinite(m.weight))
    .sort((a, b) => a.date.localeCompare(b.date));
  const now = dayNumber(today);
  const latestKg = sorted.filter(m => dayNumber(m.date) <= now).at(-1)?.weight ?? profile.initialWeightKg;
  const targetKg = weightSummary(profile)?.targetKg;
  if (goal === 'lose' && targetKg != null && latestKg <= targetKg) return { ...base, status: 'reached' };
  const last = current.history.at(-1);
  const start = Math.max(dayNumber(current.since), last ? dayNumber(last.date) + 1 : -Infinity, now - ADJUST.window);
  const points = sorted.filter(m => dayNumber(m.date) >= start && dayNumber(m.date) <= now);
  const span = points.length ? dayNumber(points.at(-1).date) - dayNumber(points[0].date) : 0;
  if (points.length < ADJUST.weighIns || span < ADJUST.days) {
    const ready = Math.max(start, points.length ? dayNumber(points[0].date) : now) + ADJUST.days;
    return { ...base, status: 'waiting', weighIns: points.length, daysLeft: Math.max(0, ready - now) };
  }
  const slope = Math.round(trend(points) * 100) / 100;
  // Expected weekly change: losing 0.5 to 1 kg (never above 1% of weight); gaining 0.25% to 0.5% of weight.
  const fast = Math.min(1, latestKg * 0.01), slow = Math.min(0.5, fast / 2);
  const band = goal === 'lose' ? [-fast, -slow] : [latestKg * 0.0025, latestKg * 0.005];
  const result = { ...base, slope, band: band.map(v => Math.round(v * 100) / 100) };
  const direction = slope > band[1] ? -1 : slope < band[0] ? 1 : 0;
  if (!direction) return { ...result, status: 'onTrack' };
  const next = Math.min(max, Math.max(min, offset + direction * ADJUST.step));
  if (next === offset) return { ...result, status: 'limit', direction };
  const entry = { date: today, change: next - offset, slope };
  const nextState = { ...current, offset: next, history: [...current.history, entry].slice(-12) };
  return { ...result, status: 'adjusted', change: next - offset, offset: next, target: estimate.target + next, state: nextState, history: nextState.history };
}

// Undoes the last automatic change. The entry stays (marked as undone) so the same data does not trigger it again.
export function undoEnergyAdjustment(state) {
  const last = state?.history?.at(-1);
  if (!last || last.undone) return state;
  return { ...state, offset: state.offset - last.change, history: [...state.history.slice(0, -1), { ...last, undone: true }] };
}

export function screeningFor(input) {
  const s = input?.screening;
  if (s == null) return { value: null };
  const answers = s?.answers;
  if (typeof s !== 'object' || !answers || typeof answers !== 'object' || PARQ.some(q => typeof answers[q.id] !== 'boolean') ||
      typeof s.pregnant !== 'boolean' || typeof s.cleared !== 'boolean') {
    return { error: 'Responda todas as perguntas da triagem de saúde.' };
  }
  const day = dayNumber(s.date);
  if (!Number.isFinite(day) || day < dayNumber('2020-01-01') || day > dayNumber(todayKey()) + 1) {
    return { error: 'A data da triagem de saúde é inválida. Responda as perguntas novamente.' };
  }
  if (s.pregnant && input.goal === 'lose') {
    return { error: 'Na gestação e até 6 meses após o parto, o app não monta plano para perder peso. Escolha outro objetivo e converse com quem acompanha o seu pré-natal.' };
  }
  const any = PARQ.some(q => answers[q.id]);
  return { value: {
    answers: Object.fromEntries(PARQ.map(q => [q.id, answers[q.id]])),
    pregnant: s.pregnant, cleared: any && s.cleared, date: s.date,
  } };
}

// pending: never answered · supervised/caution: light plan · pregnant: light plan, no energy targets · cleared/clear: normal plan.
export function screeningStatus(profile, today) {
  const s = profile?.screening;
  if (!s) return { key: 'pending', tone: 'warn', light: false, yes: [], expired: false, pregnant: false };
  const yes = PARQ.filter(q => s.answers[q.id]).map(q => q.id);
  const age = today ? dayNumber(today) - dayNumber(s.date) : 0;
  let key = 'clear', tone = 'ok';
  if (s.answers.supervised) { key = 'supervised'; tone = 'danger'; }
  else if (yes.length && !s.cleared) { key = 'caution'; tone = 'alert'; }
  else if (s.pregnant) { key = 'pregnant'; tone = 'warn'; }
  else if (yes.length) key = 'cleared';
  return { key, tone, light: ['supervised', 'caution'].includes(key) || s.pregnant, yes, pregnant: s.pregnant,
    expired: age > SCREENING_DAYS, date: s.date };
}

export function normalizeProfile(input) {
  if (!input || typeof input !== 'object' || input.adult !== true || typeof input.name !== 'string') return null;
  const name = input.name.trim();
  if (!name || name.length > 45) return null;
  const profile = { name, adult: true };
  for (const [field, values] of Object.entries(CHOICES)) {
    if (typeof input[field] !== 'string' || !Object.hasOwn(values, input[field])) return null;
    profile[field] = input[field];
  }
  const cardio = Array.isArray(input.cardio) ? input.cardio : [input.cardio];
  if (!cardio.length || cardio.length > 4 || cardio.some(value => typeof value !== 'string' || !Object.hasOwn(CARDIO, value))) return null;
  profile.cardio = [...new Set(cardio)];
  for (const field of ['sex', 'activity']) {
    if (input[field] == null || input[field] === '') continue;
    if (typeof input[field] !== 'string' || !Object.hasOwn(BODY[field], input[field])) return null;
    profile[field] = input[field];
  }
  if (filled(input.age)) {
    const age = Number(input.age);
    if (!/^\d{2,3}$/.test(String(input.age).trim()) || age < 18 || age > 100) return null;
    profile.age = age;
  }
  const { values, error } = measurementsFor(input);
  if (error) return null;
  const screening = screeningFor(input);
  if (screening.error) return null;
  return { ...profile, ...values, ...(screening.value ? { screening: screening.value } : {}) };
}

const SCHEDULES = {
  2: [0, 3], 3: [0, 2, 5], 4: [0, 2, 4, 6], 5: [0, 1, 3, 4, 6], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6],
};

function strengthSlots(profile, count) {
  const regular = profile.level === 'regular';
  const muscle = profile.goal === 'gain' || profile.goal === 'strength';
  if (regular && muscle && count >= 6) return [0, 1, 3, 4];
  if (regular && profile.goal === 'gain' && count >= 3) return count === 5 ? [0, 2, 4] : [0, 1, 2];
  if (regular && (profile.goal === 'strength' && count === 5 || count >= 6)) return [0, 2, 4];
  return [0, count >= 4 ? 2 : 1];
}

const ACCESSORIES = {
  dumbbells: { a: ['deadbug', 'curl', 'lateralraise', 'calf', 'abduction'], b: ['calf', 'reversefly', 'overheadext', 'sideplank', 'legcurl'] },
  body: { a: ['deadbug', 'abduction', 'calf', 'plank', 'legcurl'], b: ['calf', 'legcurl', 'sideplank', 'crunch', 'abduction'] },
};

export function workoutChoice(profile, day, lighter = false) {
  const days = SCHEDULES[profile.days];
  const scheduled = days.indexOf(day);
  if (scheduled === -1) return { kind: 'rest' };
  const minutes = Number(profile.minutes);
  const options = cardioChoices(profile).map(value => CARDIO_IDS[value]);
  const first = scheduled % options.length;
  const cardios = [...options.slice(first), ...options.slice(0, first)];
  const cardio = cardios[0];
  const regular = profile.level === 'regular';
  const gain = profile.goal === 'gain';
  // A "yes" in the screening (without medical clearance) or pregnancy keeps every session light.
  const light = screeningStatus(profile).light;
  // With training every day, Sunday stays as light active recovery.
  if (days.length === 7 && scheduled === 6) {
    return { kind: 'cardio', cardio, cardios, minutes: Math.min(minutes, 30), pace: 'Leve', recovery: true, light };
  }
  const strengthDays = strengthSlots(profile, days.length);
  if (!strengthDays.includes(scheduled)) {
    return { kind: 'cardio', cardio, cardios, minutes, pace: light ? 'Leve' : profile.level === 'starter' ? 'Leve a moderado' : 'Moderado', light };
  }

  const a = (strengthDays.indexOf(scheduled) % 2) === 0;
  const main = profile.equipment === 'dumbbells'
    ? (a ? ['squat', 'row', 'press', 'bridge'] : ['hinge', 'row', 'overhead', 'lunge'])
    : (a ? ['chairsquat', 'wallpush', 'pronew', 'bridge'] : ['chairsquat', 'wallpush', 'pronew', 'birddog']);
  const extras = ACCESSORIES[profile.equipment === 'dumbbells' ? 'dumbbells' : 'body'][a ? 'a' : 'b'];
  const long = minutes >= 60;
  const sets = lighter || light ? 1
    : !regular || minutes === 15 ? (long ? 2 : 1)
      : (gain || profile.goal === 'strength') && minutes >= 40 || long ? 3 : 2;
  return { kind: 'strength', cardio, cardios, minutes, ids: main, extra: extras[0], extras, sets, a, light };
}

const whole = fruit => ['mamão', 'melão'].includes(fruit) ? ' inteiro' : ' inteira';
const produce = [
  ['banana', 'couve'], ['mamão', 'cenoura'], ['maçã', 'abobrinha'], ['laranja', 'brócolis'],
  ['manga', 'repolho'], ['pera', 'abóbora'], ['melão', 'tomate'],
];

export function mealIdeas(profile, day) {
  const [fruit, veg] = produce[day];
  const vegan = profile.diet === 'vegan';
  const mixed = profile.diet === 'mixed';
  const quick = profile.kitchen === 'quick';
  const pulse = ['feijão-preto', 'lentilha', 'feijão-carioca', 'grão-de-bico', 'feijão-fradinho', 'lentilha', 'feijão-carioca'][day];
  const main = mixed
    ? ['frango', 'peixe', 'ovo', 'frango', 'sardinha', 'carne magra', 'ovo'][day]
    : vegan ? ['tofu', 'grão-de-bico', 'tofu', 'feijão-branco', 'tofu', 'feijão-preto', 'lentilha'][day]
      : day % 2 === 0 ? 'ovo' : 'tofu';
  const base = day % 3 === 0 ? 'arroz integral' : day % 3 === 1 ? 'arroz' : 'mandioca';
  const breakfast = vegan ? 'Mingau de aveia com ' + fruit + ' e bebida de soja fortificada sem açúcar'
    : (day % 2 === 0 ? 'Iogurte natural com aveia e ' + fruit : 'Pão integral, ovo mexido e ' + fruit);
  const summary = weightSummary(profile);
  const weightLoss = profile.goal === 'lose' && (summary?.bmi ?? 0) >= 25;
  const gain = profile.goal === 'gain';
  const snack = gain
    ? (vegan ? fruit + ', aveia e iogurte natural de soja fortificado' : fruit + ', aveia e iogurte natural')
    : weightLoss
      ? (vegan ? fruit + whole(fruit) + ' e grão-de-bico crocante' : fruit + whole(fruit) + ' e iogurte natural sem açúcar')
      : vegan ? 'Pão integral com pasta caseira de grão-de-bico e ' + fruit
        : (day % 2 === 0 ? 'Fruta da estação com iogurte natural' : fruit + ' com aveia e iogurte natural');
  const preparation = quick ? 'Aproveite grãos já cozidos e legumes congelados sem molho.'
    : 'Cozinhe os grãos em lote e alterne o legume ao longo da semana.';
  return [
    { id: 'breakfast', period: 'Café da manhã', icon: 'sun', name: breakfast,
      portion: 'Varie a fruta com o que estiver na estação.' },
    { id: 'lunch', period: 'Almoço', icon: 'fork', name: base + ', ' + pulse + ', ' + main + ' e ' + veg,
      portion: weightLoss ? 'Inclua hortaliças e feijão e sirva porções que satisfaçam sua fome. ' + preparation
        : gain ? 'Inclua a fonte de proteína com o arroz e os legumes. ' + preparation : preparation },
    { id: 'snack', period: 'Lanche', icon: 'apple', name: snack,
      portion: gain ? 'Uma opção para distribuir alimentos com proteína ao longo do dia.'
        : 'Use como opção para quando sentir fome entre refeições.' },
    { id: 'dinner', period: 'Jantar', icon: 'moon',
      name: gain ? 'Tigela de ' + base + ' com ' + main + ', ' + pulse + ' e ' + veg
        : quick ? 'Tigela de ' + pulse + ' com ' + veg + ', ' + base + ' e limão'
          : 'Sopa de ' + pulse + ' com ' + veg + ', batata e ervas',
      portion: quick ? 'Monte com sobras bem armazenadas e tempere na hora.' : 'Congele porções para os dias mais corridos.' },
  ];
}
