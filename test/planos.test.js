import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { CARDIO, CHOICES, DEFAULTS, bmiCategory, energyEstimate, mealIdeas, normalizeProfile, weightSummary, workoutChoice } from '../app/personalizacao.js';

test('perfil adulto e cardápios por preferência e preparo', () => {
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, days: '8' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, minutes: '45' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, days: '7', minutes: '120' }).days, '7');
  assert.deepEqual(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, cardio: 'bike' }).cardio, ['bike']);
  assert.deepEqual(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, cardio: ['elliptical', 'bike', 'elliptical'] }).cardio, ['elliptical', 'bike']);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, cardio: [] }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, cardio: ['remo'] }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, age: '17' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, sex: 'outro' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, age: '40', sex: '', activity: '' }).age, 40);
  assert.doesNotMatch(mealIdeas({ ...DEFAULTS, goal: 'lose', heightCm: 170, initialWeightKg: 90, lossKg: 5 }, 6)[2].name, /melão inteira/i);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: ' Ana ', adult: true }).name, 'Ana');
  for (let day = 0; day < 7; day++) {
    const mixed = mealIdeas(DEFAULTS, day);
    const vegan = mealIdeas({ ...DEFAULTS, diet: 'vegan' }, day);
    const vegetarian = mealIdeas({ ...DEFAULTS, diet: 'vegetarian' }, day);
    assert.equal(vegan.length, 4);
    assert.notEqual(vegan[1].name, mixed[1].name);
    assert.doesNotMatch(vegan.map(meal => meal.name).join(' '), /frango|peixe|sardinha|ovo|iogurte|carne/);
    assert.doesNotMatch(vegetarian.map(meal => meal.name).join(' '), /frango|peixe|sardinha|carne/);
    assert.notEqual(mealIdeas({ ...DEFAULTS, kitchen: 'cook' }, day)[3].name, mixed[3].name);
  }
});

test('todas as combinações respeitam os dias, o equipamento e o tempo selecionados', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const begin = html.indexOf('const exercise =');
  const end = html.indexOf('// Fallback Canvas 2D poses', begin);
  const context = vm.createContext({ DEFAULTS, workoutChoice, isDeload: () => false, profile: null });
  new vm.Script(html.slice(begin, end) + '\nObject.assign(globalThis, {workoutFor, planMinutes, exercise});').runInContext(context);
  for (const goal of Object.keys(CHOICES.goal)) {
    for (const level of Object.keys(CHOICES.level)) {
      for (const days of Object.keys(CHOICES.days)) {
        for (const minutes of Object.keys(CHOICES.minutes)) {
          for (const equipment of Object.keys(CHOICES.equipment)) {
            const cardio = [['outdoor'], ['elliptical', 'bike'], ['treadmill', 'bike', 'elliptical', 'outdoor']][(Number(days) + Number(minutes)) % 3];
            context.profile = { ...DEFAULTS, goal, level, days, minutes, equipment, cardio };
            const week = Array.from({ length: 7 }, (_, i) => context.workoutFor(new Date(2026, 11, 7 + i, 12)));
            assert.equal(week.filter(plan => plan.steps.length).length, Number(days));
            assert.ok(week.filter(plan => plan.steps.some(step => step.sets)).length >= 2);
            assert.ok(week.every(plan => context.planMinutes(plan) <= Number(minutes)));
            assert.ok(week.every(plan => plan.steps.every(step => step.minutes >= 1 && step.minutes <= 120 && context.exercise[step.id])));
            assert.ok(week.every(plan => plan.steps.length <= 16));
            if (Number(minutes) >= 60) assert.ok(week.every(plan => !plan.steps.length || context.planMinutes(plan) >= Number(minutes) * 0.85 || plan.name === 'Recuperação ativa'));
            const used = new Set(week.flatMap(plan => plan.steps.map(step => step.id)));
            for (const option of cardio) assert.ok(used.has({ outdoor: 'walkfree', treadmill: 'walk', bike: 'cycle', elliptical: 'elliptical' }[option]) || Number(days) < cardio.length);
            if (equipment === 'body') {
              assert.ok(week.every(plan => plan.steps.every(step => !context.exercise[step.id].load)));
            }
          }
        }
      }
    }
  }
  assert.equal(workoutChoice({ ...DEFAULTS, cardio: 'bike' }, 0).cardio, 'cycle');
  assert.equal(Object.keys(CARDIO).length, 4);
  const daily = { ...DEFAULTS, days: '7', minutes: '90', cardio: ['elliptical', 'bike'] };
  assert.equal(workoutChoice(daily, 6).recovery, true);
  assert.equal(workoutChoice(daily, 6).minutes, 30);
  context.profile = daily;
  const combined = context.workoutFor(new Date(2026, 11, 8, 12));
  assert.equal(combined.name, 'Cardio combinado');
  assert.deepEqual([...new Set(combined.steps.map(step => step.id))], ['cycle', 'elliptical']);
  context.profile = { ...DEFAULTS, goal: 'gain', level: 'regular', days: '6', minutes: '120', equipment: 'dumbbells' };
  const strong = Array.from({ length: 7 }, (_, i) => context.workoutFor(new Date(2026, 11, 7 + i, 12)));
  assert.equal(strong.filter(plan => plan.steps.some(step => step.sets)).length, 4);
  assert.ok(strong[0].steps.filter(step => step.sets).length > 5);
  assert.ok(strong[0].steps.filter(step => step.sets).every(step => step.sets === 3));
  assert.ok(workoutChoice({ ...DEFAULTS, goal: 'strength', level: 'regular', minutes: '40' }, 0).sets >
    workoutChoice(DEFAULTS, 0).sets);
});

test('medidas iniciais, IMC e metas de peso usam as mesmas regras do cadastro', async () => {
  const { measurementsFor, weightSummary } = await import('../app/personalizacao.js');
  const legacy = { ...DEFAULTS, name: 'Ana', adult: true };
  assert.deepEqual(normalizeProfile(legacy), legacy);
  assert.equal(normalizeProfile({ ...legacy, goal: 'lose' }), null);
  assert.equal(normalizeProfile({ ...legacy, goal: 'gain' }), null);
  assert.equal(normalizeProfile({ ...legacy, heightCm: '170' }), null);
  assert.deepEqual(measurementsFor({ goal: 'routine' }), { values: {} });

  const lose = normalizeProfile({ ...legacy, goal: 'lose', heightCm: '175', initialWeightKg: '90,0', lossKg: '12,0' });
  assert.equal(lose.initialWeightKg, 90);
  assert.equal(lose.heightCm, 175);
  assert.equal(lose.lossKg, 12);
  const summary = weightSummary(lose);
  assert.ok(summary.bmi > 29.3 && summary.bmi < 29.5);
  assert.equal(summary.targetKg, 78);
  assert.equal(summary.firstLossKg, 4.5);
  assert.equal(summary.firstTargetKg, 85.5);
  assert.notEqual(mealIdeas(lose, 0)[2].name, mealIdeas(legacy, 0)[2].name);

  const healthyRange = normalizeProfile({ ...legacy, goal: 'lose', heightCm: '175', initialWeightKg: '68', lossKg: '2' });
  assert.equal(weightSummary(healthyRange).firstTargetKg, null);
  assert.equal(mealIdeas(healthyRange, 0)[2].name, mealIdeas(legacy, 0)[2].name);
  assert.equal(normalizeProfile({ ...lose, heightCm: '170', initialWeightKg: '49', lossKg: '3' }), null);
  assert.equal(normalizeProfile({ ...lose, heightCm: '170', initialWeightKg: '54', lossKg: '2' }), null);
  assert.equal(normalizeProfile({ ...lose, lossKg: '0' }), null);
  assert.equal(normalizeProfile({ ...lose, heightCm: 'Infinity' }), null);

  const gain = normalizeProfile({ ...lose, goal: 'gain', days: '4', minutes: '40', level: 'regular', equipment: 'dumbbells' });
  assert.equal(gain.lossKg, undefined);
  assert.equal(weightSummary(gain).targetKg, null);
  assert.notEqual(mealIdeas(gain, 0)[3].name, mealIdeas(legacy, 0)[3].name);
  const week = profile => Array.from({ length: 7 }, (_, day) => workoutChoice(profile, day));
  assert.equal(week(gain).filter(day => day.kind === 'strength').length, 3);
  assert.equal(week(gain).find(day => day.kind === 'strength').sets, 3);
  const maintain = { ...gain, goal: 'routine' };
  assert.equal(week(maintain).filter(day => day.kind === 'strength').length, 2);
  assert.equal(week(maintain).find(day => day.kind === 'strength').sets, 2);
});

test('IMC por categoria, cintura, ritmo de perda e estimativa de energia', () => {
  assert.deepEqual([17, 22, 27, 32, 37, 42].map(value => bmiCategory(value).key), ['under', 'normal', 'over', 'obese1', 'obese2', 'obese3']);
  assert.equal(bmiCategory(18.5).key, 'normal');
  assert.equal(bmiCategory(25).key, 'over');
  const lose = normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, goal: 'lose', heightCm: '165', initialWeightKg: '80', lossKg: '10',
    waistCm: '92', sex: 'female', age: '40', activity: 'sedentary', days: '4', minutes: '60' });
  const summary = weightSummary(lose);
  assert.equal(summary.category.key, 'over');
  assert.deepEqual(summary.weeks, [13, 25]);
  assert.ok(summary.waistRatio > 0.55 && summary.waistRatio < 0.56);
  const energy = energyEstimate(lose);
  // Mifflin-St Jeor: 10·80 + 6,25·165 − 5·40 − 161 = 1470 kcal em repouso
  assert.equal(energy.resting, 1450);
  assert.ok(energy.target < energy.maintain && energy.target >= 1200);
  assert.deepEqual(energy.protein, [128, 160]);
  assert.equal(energyEstimate({ ...lose, age: undefined }), null);
  assert.equal(energyEstimate({ ...lose, age: 0 }), null);
  const heavy = energyEstimate({ ...lose, initialWeightKg: 120, lossKg: 20 });
  assert.equal(heavy.referenceKg, 68.1);
  const small = energyEstimate({ ...lose, initialWeightKg: 66, heightCm: 150, age: 70, lossKg: 4 });
  assert.equal(small.target, 1200);
  assert.equal(small.floorApplied, true);
  assert.equal(normalizeProfile({ ...lose, waistCm: '20' }), null);
});
