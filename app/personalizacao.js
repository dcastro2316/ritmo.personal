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
};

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
  return error ? null : { ...profile, ...values };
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
  // With training every day, Sunday stays as light active recovery.
  if (days.length === 7 && scheduled === 6) {
    return { kind: 'cardio', cardio, cardios, minutes: Math.min(minutes, 30), pace: 'Leve', recovery: true };
  }
  const strengthDays = strengthSlots(profile, days.length);
  if (!strengthDays.includes(scheduled)) {
    return { kind: 'cardio', cardio, cardios, minutes, pace: profile.level === 'starter' ? 'Leve a moderado' : 'Moderado' };
  }

  const a = (strengthDays.indexOf(scheduled) % 2) === 0;
  const main = profile.equipment === 'dumbbells'
    ? (a ? ['squat', 'row', 'press', 'bridge'] : ['hinge', 'row', 'overhead', 'lunge'])
    : (a ? ['chairsquat', 'wallpush', 'pronew', 'bridge'] : ['chairsquat', 'wallpush', 'pronew', 'birddog']);
  const extras = ACCESSORIES[profile.equipment === 'dumbbells' ? 'dumbbells' : 'body'][a ? 'a' : 'b'];
  const long = minutes >= 60;
  const sets = lighter ? 1
    : !regular || minutes === 15 ? (long ? 2 : 1)
      : (gain || profile.goal === 'strength') && minutes >= 40 || long ? 3 : 2;
  return { kind: 'strength', cardio, cardios, minutes, ids: main, extra: extras[0], extras, sets, a };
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
