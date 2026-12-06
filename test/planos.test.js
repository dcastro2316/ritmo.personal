import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { CHOICES, DEFAULTS, mealIdeas, normalizeProfile, workoutChoice } from '../app/personalizacao.js';

test('perfil adulto e cardápios por preferência e preparo', () => {
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana' }), null);
  assert.equal(normalizeProfile({ ...DEFAULTS, name: 'Ana', adult: true, days: '7' }), null);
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
            context.profile = { ...DEFAULTS, goal, level, days, minutes, equipment };
            const week = Array.from({ length: 7 }, (_, i) => context.workoutFor(new Date(2026, 11, 7 + i, 12)));
            assert.equal(week.filter(plan => plan.steps.length).length, Number(days));
            assert.ok(week.filter(plan => plan.steps.some(step => step.sets)).length >= 2);
            assert.ok(week.every(plan => context.planMinutes(plan) <= Number(minutes)));
            if (equipment === 'body') {
              assert.ok(week.every(plan => plan.steps.every(step => !context.exercise[step.id].load)));
            }
          }
        }
      }
    }
  }
  assert.equal(workoutChoice({ ...DEFAULTS, cardio: 'bike' }, 0).cardio, 'cycle');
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
