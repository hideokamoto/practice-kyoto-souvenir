import { mulberry32 } from '../lib/rng';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { kakei, meta } from '../testing/fixtures';
import type { KakeiItem } from '../../data/types';
import type { Datasets, Question } from '../question';
import { describeEach } from '../testing/cases';
import { KAKEI_TEMPLATES } from './kakei';

const t = (id: string) => KAKEI_TEMPLATES.find((x) => x.id === id)!;
const S = ['kakei'];

const items = [
  kakei({ item: '牛肉', kyotoRank: 1, kyotoValue: 36081, top: { city: '京都市', value: 36081 } }),
  kakei({ item: 'バター', kyotoRank: 1, kyotoValue: 1976, top: { city: '京都市', value: 1976 } }),
  kakei({ item: 'パン', kyotoRank: 3, kyotoValue: 39347, top: { city: '神戸市', value: 41967 } }),
  kakei({ item: 'コーヒー', kyotoRank: 2, top: { city: '金沢市', value: 2000 } }),
  kakei({ item: 'コーヒー・ココア', kyotoRank: 40, top: { city: '金沢市', value: 3000 } }),
  kakei({ item: 'まぐろ', kyotoRank: 45, top: { city: '静岡市', value: 3000 } }),
  kakei({ item: 'かつお', kyotoRank: 30, top: { city: '高知市', value: 3000 } }),
  kakei({ item: 'しじみ', kyotoRank: 50, top: { city: '松江市', value: 3000 } }),
  kakei({ item: '納豆', kyotoRank: 20, top: { city: '水戸市', value: 3000 } }),
  kakei({
    item: 'ねぎ',
    kyotoRank: 1,
    measure: 'quantity',
    unit: 'g',
    top: { city: '京都市', value: 9 },
  }),
  kakei({
    item: 'さけ',
    kyotoRank: 51,
    measure: 'quantity',
    unit: 'g',
    top: { city: '札幌市', value: 9 },
  }),
];
const data: Datasets = {
  kakei: { meta: [meta('kakei')], period: '2023年（令和5年）～2025年（令和7年）平均', items },
};

const first = t('kakei.first');
const rank = t('kakei.rank');
const topCity = t('kakei.topCity');

/** 京都市が下位半分の、金額の品目 */
const LOW_AMOUNT_ITEMS = ['コーヒー・ココア', 'まぐろ', 'かつお', 'しじみ'];

function expectAmountPrompt(prompt: string, explanation: string): void {
  expect(prompt).toContain('支出金額');
  expect(prompt).toContain('52');
  expect(explanation).toContain('2023年');
}

function expectBeef(q: Question): void {
  const { choices, prompt, explanation } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('牛肉');
  for (const c of choices.filter((c) => c !== '牛肉')) expect(LOW_AMOUNT_ITEMS).toContain(c);
  expectAmountPrompt(prompt, explanation);
}

function lowRankDistractors(): void {
  for (let seed = 0; seed < 30; seed++) expectBeef(first.build(items[0], data, mulberry32(seed))!);
}

function quantityNeedsDistractors(): void {
  expect(first.build(items[9], data, mulberry32(1))).toBeNull();
}

function skipsContainedNames(): void {
  const coffee = kakei({ item: 'コーヒー', kyotoRank: 1, top: { city: '京都市', value: 1 } });
  const q = first.build(coffee, data, mulberry32(4));
  expect(q?.choices ?? []).not.toContain('コーヒー・ココア');
}

function expectBreadBand(q: Question): void {
  const { explanation } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('1〜5位');
  expect(explanation).toContain('3位');
  expect(explanation).toContain('神戸市');
}

function fourBands(): void {
  expectBreadBand(rank.build(items[2], data, mulberry32(1))!);
  const q2 = rank.build(items[7], data, mulberry32(1))!;
  expect(answerOf(q2)).toBe('31〜52位');
}

const itemNames = (xs: readonly KakeiItem[]) => xs.map((i) => i.item).sort();

function expectKobe(q: Question): void {
  const { choices } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('神戸市');
  expect(choices).toContain('京都市');
}

function topCityWithKyoto(): void {
  expect(itemNames(topCity.candidates(data))).toEqual(['コーヒー', 'パン']);
  for (let seed = 0; seed < 20; seed++)
    expectKobe(topCity.build(items[2], data, mulberry32(seed))!);
}

describeEach([
  [
    'kakei.first（京都市が 1 位の品目）',
    [
      ['同じ measure で、京都市が下位半分の品目を誤答にする', lowRankDistractors],
      ['数量の品目は「購入数量」で聞き、誤答が足りなければ作らない', quantityNeedsDistractors],
      ['正解と名前が包含関係にある品目は誤答にしない', skipsContainedNames],
    ],
  ],
  ['kakei.rank（京都市の順位帯）', [['4 つの順位帯から選ぶ', fourBands]]],
  [
    'kakei.topCity（1 位の都市）',
    [['京都市が 2〜3 位の品目で、1 位の都市を当てる。京都市は必ず誤答に入る', topCityWithKyoto]],
  ],
]);
