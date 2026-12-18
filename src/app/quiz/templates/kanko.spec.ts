import { mulberry32 } from '../lib/rng';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { kanko, meta } from '../testing/fixtures';
import type { Datasets, Question } from '../question';
import { describeEach } from '../testing/cases';
import { distanceKm, KANKO_TEMPLATES } from './kanko';

const t = (id: string) => KANKO_TEMPLATES.find((x) => x.id === id)!;
const S = ['kyoto-kanko', 'gsi'];

// 実在の施設の座標（京都府観光施設一覧の値に近いもの）
const items = [
  kanko({ id: '1', name: '清水寺', lat: 34.9949, lon: 135.785, ward: '東山' }),
  kanko({ id: '2', name: '高台寺', lat: 35.0006, lon: 135.7809, ward: '東山' }), // 清水寺から約 0.7km
  kanko({ id: '3', name: '八坂神社', lat: 35.0037, lon: 135.7786, ward: '東山' }), // 約 1.1km
  kanko({ id: '4', name: '知恩院', lat: 35.0054, lon: 135.7832, ward: '東山' }), // 約 1.2km
  kanko({ id: '5', name: '平安神宮', lat: 35.016, lon: 135.7824, ward: '左京' }), // 約 2.4km
  kanko({ id: '6', name: '銀閣寺', lat: 35.027, lon: 135.7982, ward: '左京' }), // 約 3.7km
  kanko({ id: '7', name: '金閣寺', lat: 35.0394, lon: 135.7292, ward: '北' }),
  kanko({ id: '8', name: '仁和寺', lat: 35.031, lon: 135.7139, ward: '右京' }),
  kanko({ id: '9', name: '仁和寺霊宝館', lat: 35.0313, lon: 135.7143, ward: '右京' }),
  kanko({ id: '10', name: '伏見稲荷大社', lat: 34.9671, lon: 135.7727, ward: '伏見' }),
  kanko({ id: '11', name: '京都市美術館', lat: 35.0125, lon: 135.7826, ward: '左京' }),
];
const data: Datasets = { kanko: { meta: [meta('kyoto-kanko')], items } };

const aerial = t('kanko.aerial');
const ward = t('kanko.ward');
const nearest = t('kanko.nearest');
const kiyomizu = items[0];

const byName = (name: string) => items.find((i) => i.name === name)!;
const namesOf = (xs: readonly { name: string }[]) => xs.map((x) => x.name);

function kiyomizuToKinkakuji(): void {
  const d = distanceKm(items[0], items[6]);
  expect(d).toBeGreaterThan(7);
  expect(d).toBeLessThan(8);
}

function expectLandmarkNames(names: string[]): void {
  expect(names).toContain('清水寺');
  expect(names).not.toContain('京都市美術館');
}

const KIYOMIZU_CENTER = { kind: 'aerial', lat: 34.9949, lon: 135.785 };

function expectKiyomizuAerial(q: Question): void {
  const { media } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('清水寺');
  expect(media).toEqual(expect.objectContaining(KIYOMIZU_CENTER));
}

function landmarksWithAerial(): void {
  expectLandmarkNames(namesOf(aerial.candidates(data)));
  expectKiyomizuAerial(aerial.build(kiyomizu, data, mulberry32(1))!);
}

/** 正解以外の選択肢が、どれも清水寺から min km 以上離れている */
function expectApartFromKiyomizu(choices: string[], answer: string, min: number): void {
  for (const c of choices.filter((c) => c !== answer))
    expect(distanceKm(kiyomizu, byName(c))).toBeGreaterThanOrEqual(min);
}

function expectFarDistractors(q: Question | null): void {
  if (q) expectApartFromKiyomizu(q.choices, '清水寺', 1.5);
}

function farDistractors(): void {
  for (let seed = 0; seed < 30; seed++)
    expectFarDistractors(aerial.build(kiyomizu, data, mulberry32(seed)));
}

function skipsWardNames(): void {
  const names = namesOf(ward.candidates(data));
  expect(names).not.toContain('伏見稲荷大社');
  const q = ward.build(items[6], data, mulberry32(2))!;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('北区');
}

function landmarkOrigins(): void {
  expect(namesOf(nearest.candidates(data))).not.toContain('京都市美術館');
}

/** q があれば check で確かめて 1、なければ 0 */
function counted(q: Question | null, check: (q: Question) => void): number {
  return q ? checkedOnce(q, check) : 0;
}

function checkedOnce(q: Question, check: (q: Question) => void): number {
  check(q);
  return 1;
}

const expectNoAnnex = (q: Question) => expect(q.choices).not.toContain('仁和寺霊宝館');

/** 正解は、他の選択肢より 1.6 倍以上近い */
function expectNearestFirst(choices: string[], answer: string): void {
  const dAns = distanceKm(kiyomizu, byName(answer));
  for (const c of choices.filter((c) => c !== answer))
    expect(distanceKm(kiyomizu, byName(c))).toBeGreaterThanOrEqual(dAns * 1.6);
}

/** 美術館・ホテルなど、京都の知識で解けない施設は選択肢にしない */
const expectNoMuseum = (choices: string[]) => expect(choices).not.toContain('京都市美術館');

function expectNearestKiyomizu(q: Question): void {
  const { choices, explanation } = q;
  expectWellFormed(q, S);
  expectNearestFirst(choices, answerOf(q));
  expect(explanation).toMatch(/km/);
  expectNoMuseum(choices);
}

/** シード seed で仁和寺と清水寺を起点に作り、作れた問題の数を返す */
const buildBoth = (seed: number) =>
  counted(nearest.build(items[7], data, mulberry32(seed)), expectNoAnnex) +
  counted(nearest.build(kiyomizu, data, mulberry32(seed)), expectNearestKiyomizu);

function nearestRules(): void {
  let built = 0;
  for (let seed = 0; seed < 40; seed++) built += buildBoth(seed);
  expect(built).toBeGreaterThan(0);
}

describeEach([
  ['distanceKm', [['清水寺〜金閣寺はおよそ 7.5km', kiyomizuToKinkakuji]]],
  [
    'kanko.aerial（航空写真）',
    [
      ['寺社・城などの名前のものが対象で、中心の座標の航空写真を出す', landmarksWithAerial],
      ['誤答は正解から 1.5km 以上離れた施設だけ', farDistractors],
    ],
  ],
  ['kanko.ward', [['名前に区名が入っている施設は対象外', skipsWardNames]]],
  [
    'kanko.nearest（いちばん近い施設）',
    [
      ['起点も寺社などの名所に限る', landmarkOrigins],
      ['正解は他の選択肢より 1.6 倍以上近く、名前が包含関係の施設は選択肢にしない', nearestRules],
    ],
  ],
]);
