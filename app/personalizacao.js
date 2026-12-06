export const SOURCES = {
  activity: 'https://www.who.int/publications/i/item/9789240015128',
  strength: 'https://pubmed.ncbi.nlm.nih.gov/41843416/',
  brasil: 'https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf/view',
  nutrition: 'https://www.who.int/health-topics/healthy-diet/',
  bmi: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight',
  weight: 'https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/programa-peso-saudavel/peso-saudavel/',
  protein: 'https://pubmed.ncbi.nlm.nih.gov/28698222/',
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
  days: { 2: '2 dias · seg e qui', 3: '3 dias · seg, qua e sáb', 4: '4 dias · seg, qua, sex e dom', 5: '5 dias · seg, ter, qui, sex e dom' },
  minutes: { 15: 'Até 15 min', 25: 'Até 25 min', 40: 'Até 40 min' },
  equipment: { body: 'Peso do corpo e apoio firme', dumbbells: 'Tenho halteres' },
  cardio: { outdoor: 'Caminhada ao ar livre', treadmill: 'Esteira', bike: 'Bicicleta ergométrica' },
  diet: { mixed: 'Variada', vegetarian: 'Vegetariana com ovos e leite', vegan: 'Vegetal, sem ingredientes de origem animal' },
  kitchen: { quick: 'Montagem rápida', cook: 'Posso cozinhar na semana' },
};

export const DEFAULTS = {
  name: '', goal: 'routine', level: 'starter', days: '3', minutes: '25',
  equipment: 'body', cardio: 'outdoor', diet: 'mixed', kitchen: 'quick', adult: false,
};

const roundKg = value => Math.round(value * 10) / 10;
const calculateBmi = (weightKg, heightCm) => weightKg / (heightCm / 100) ** 2;

function measure(value, min, max) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d{1,3}(?:[.,]\d)?$/.test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return number >= min && number <= max ? number : null;
}

export function measurementsFor(input) {
  const requiresMeasurements = input.goal === 'lose' || input.goal === 'gain';
  const hasMeasurements = [input.heightCm, input.initialWeightKg].some(value => typeof value === 'string' ? value.trim() !== '' : value != null);
  if (!requiresMeasurements && !hasMeasurements) return { values: {} };
  const heightCm = measure(input.heightCm, 100, 250);
  const initialWeightKg = measure(input.initialWeightKg, 25, 500);
  if (heightCm === null || initialWeightKg === null) {
    return { error: 'Informe a altura em centímetros e o peso inicial em quilos. Use até uma casa decimal.' };
  }
  const values = { heightCm, initialWeightKg };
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
  return { bmi, targetKg, firstLossKg, firstTargetKg: firstLossKg === null ? null : roundKg(initialWeightKg - firstLossKg) };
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
  const { values, error } = measurementsFor(input);
  return error ? null : { ...profile, ...values };
}

const SCHEDULES = {
  2: [0, 3], 3: [0, 2, 5], 4: [0, 2, 4, 6], 5: [0, 1, 3, 4, 6],
};

export function workoutChoice(profile, day, lighter = false) {
  const days = SCHEDULES[profile.days];
  const scheduled = days.indexOf(day);
  if (scheduled === -1) return { kind: 'rest' };
  const minutes = Number(profile.minutes);
  const cardio = { outdoor: 'walkfree', treadmill: 'walk', bike: 'cycle' }[profile.cardio];
  const regular = profile.level === 'regular';
  const gain = profile.goal === 'gain';
  const strengthDays = regular && gain && days.length >= 3
    ? (days.length === 5 ? [0, 2, 4] : [0, 1, 2])
    : regular && profile.goal === 'strength' && days.length === 5 ? [0, 2, 4] : [0, days.length >= 4 ? 2 : 1];
  if (!strengthDays.includes(scheduled)) {
    return { kind: 'cardio', cardio, minutes, pace: profile.level === 'starter' ? 'Leve a moderado' : 'Moderado' };
  }

  const a = (strengthDays.indexOf(scheduled) % 2) === 0;
  const main = profile.equipment === 'dumbbells'
    ? (a ? ['squat', 'row', 'press', 'bridge'] : ['hinge', 'row', 'overhead', 'lunge'])
    : (a ? ['chairsquat', 'wallpush', 'pronew', 'bridge'] : ['chairsquat', 'wallpush', 'pronew', 'birddog']);
  const extra = a ? 'deadbug' : 'calf';
  const sets = lighter || !regular || minutes === 15
    ? 1 : (gain || profile.goal === 'strength') && minutes === 40 ? 3 : 2;
  return { kind: 'strength', cardio, minutes, ids: main, extra, sets, a };
}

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
      ? (vegan ? fruit + ' inteira e grão-de-bico crocante' : fruit + ' inteira e iogurte natural sem açúcar')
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
