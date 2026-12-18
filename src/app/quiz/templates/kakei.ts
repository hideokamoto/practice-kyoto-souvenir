import type { KakeiData, KakeiItem } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Level } from '../question';
import { shuffle, type Rng } from '../lib/rng';
import { containsLoosely } from '../lib/text';
import { baseSpec, defineTemplate, fmtNumber, inRange, type AnyTemplate } from './shared/common';

const SOURCES = ['kakei'];
const KYOTO = '京都市';

interface KakeiSource {
  kakei?: KakeiData;
}

const data = (d: KakeiSource) => d.kakei;
const items = (d: KakeiSource) => d.kakei?.items ?? [];
const measureLabel = ({ measure }: KakeiItem) =>
  measure === 'amount' ? '年間支出金額' : '年間購入数量';
const valueText = (v: number, unit: string) => `${fmtNumber(v)}${unit}`;
const keyOf = ({ group, item, measure }: KakeiItem) => `${group}/${item}/${measure}`;
const note = ({ period }: KakeiData) => `${period}、二人以上の世帯の 1 世帯あたり。`;
const noteOf = (d: KakeiSource) => note(data(d)!);

/**
 * 誤答にする品目の、京都市の順位。かんたんは下から 4 分の 1、ふつうは下半分、
 * むずかしいは京都市が 2〜5 位の品目（「京都市が多そう」に見えるもの）。
 */
const FIRST_DISTRACTOR: Record<Level, (x: KakeiItem) => boolean> = {
  easy: (x) => x.kyotoRank > (x.cities * 3) / 4,
  normal: (x) => x.kyotoRank > x.cities / 2,
  hard: (x) => x.kyotoRank >= 2 && x.kyotoRank <= 5,
};

const sameMeasure = ({ measure: a }: KakeiItem, { measure: b }: KakeiItem) => a === b;
/** 品目名がもう一方を含まない */
const distinctItems = ({ item: a }: KakeiItem, { item: b }: KakeiItem) =>
  !containsLoosely(a, b) && !containsLoosely(b, a);

const firstMatch = (i: KakeiItem, level: Level) => (x: KakeiItem) =>
  sameMeasure(x, i) && FIRST_DISTRACTOR[level](x) && distinctItems(x, i);

const firstPool = (i: KakeiItem, d: KakeiSource, level: Level) =>
  items(d).filter(firstMatch(i, level));

function firstText(i: KakeiItem, notes: string) {
  const { item, cities, kyotoValue, unit } = i;
  return {
    prompt: `京都市の 1 世帯あたり${measureLabel(i)}が、${cities}市の中で 1 位の品目は？`,
    explanation: `「${item}」は京都市が ${cities}市中 1 位（${valueText(kyotoValue, unit)}）。${notes}`,
  };
}

function firstSpec(i: KakeiItem, d: KakeiSource, pool: KakeiItem[], rng: Rng): QuestionSpec {
  const { item } = i;
  return {
    ...baseSpec('kakei.first', keyOf(i), item, SOURCES),
    ...firstText(i, noteOf(d)),
    distractors: shuffle(pool, rng).map((x) => x.item),
  };
}

const first = defineTemplate<KakeiItem>({
  id: 'kakei.first',
  needs: 'kakei',
  candidates: (d) => items(d).filter((i) => i.kyotoRank === 1),
  key: keyOf,
  build: (i, d, rng, level = 'normal') =>
    makeQuestion(firstSpec(i, d, firstPool(i, d, level), rng), rng),
});

interface Bucket {
  label: string;
  lo: number;
  hi: number;
}

/** 上半分か下半分の 2 択 */
function halves({ cities: n }: KakeiItem): Bucket[] {
  const half = Math.ceil(n / 2);
  return [
    { label: `1〜${half}位`, lo: 1, hi: half },
    { label: `${half + 1}〜${n}位`, lo: half + 1, hi: n },
  ];
}

/** 4 つの幅 */
const widths = ({ cities: n }: KakeiItem): Bucket[] => [
  { label: '1〜5位', lo: 1, hi: 5 },
  { label: '6〜15位', lo: 6, hi: 15 },
  { label: '16〜30位', lo: 16, hi: 30 },
  { label: `31〜${n}位`, lo: 31, hi: n },
];

const NEIGHBOR_OFFSETS = [-3, -2, -1, 1, 2, 3];

/** r の前後 3 位以内で、1〜n 位に入る順位 */
const neighborRanks = (r: number, n: number) =>
  NEIGHBOR_OFFSETS.map((x) => r + x).filter((x) => x >= 1 && x <= n);

const rankBucket = (x: number): Bucket => ({ label: `${x}位`, lo: x, hi: x });

/** 順位そのもの（前後 3 位以内の順位を誤答にする） */
function exactRanks({ kyotoRank: r, cities: n }: KakeiItem, rng: Rng): Bucket[] {
  const near = shuffle(neighborRanks(r, n), rng).slice(0, 3);
  return [r, ...near].map(rankBucket);
}

/**
 * 順位の選択肢。かんたんは上半分か下半分の 2 択、ふつうは 4 つの幅、
 * むずかしいは順位そのもの（前後 3 位以内の順位を誤答にする）。
 */
const BUCKETS: Record<Level, (i: KakeiItem, rng: Rng) => Bucket[]> = {
  easy: halves,
  normal: widths,
  hard: exactRanks,
};

const holds = (r: number) => (b: Bucket) => inRange(r, b.lo, b.hi);

const topText = ({ top: { city, value }, unit }: KakeiItem) =>
  city === KYOTO ? '1位は京都市' : `1位は${city}（${valueText(value, unit)}）`;

function rankText(i: KakeiItem, notes: string) {
  const { item, cities, kyotoRank, kyotoValue, unit } = i;
  return {
    prompt: `京都市の「${item}」の 1 世帯あたり${measureLabel(i)}は、${cities}市中何位？`,
    explanation: `京都市は ${kyotoRank}位（${valueText(kyotoValue, unit)}）。${topText(i)}。${notes}`,
  };
}

/** 京都市の順位を含む幅を正解に、残りを誤答にする */
function rankChoices(bs: Bucket[], r: number) {
  const answer = bs.find(holds(r))!;
  return {
    answer: answer.label,
    distractors: bs.filter((b) => b !== answer).map((b) => b.label),
    minChoices: bs.length,
  };
}

const rankHead = (i: KakeiItem) => ({ template: 'kakei.rank', key: keyOf(i), sources: SOURCES });

function rankSpec(i: KakeiItem, d: KakeiSource, bs: Bucket[]): QuestionSpec {
  const { kyotoRank } = i;
  return { ...rankHead(i), ...rankText(i, noteOf(d)), ...rankChoices(bs, kyotoRank) };
}

const rank = defineTemplate<KakeiItem>({
  id: 'kakei.rank',
  needs: 'kakei',
  candidates: (d) => items(d).filter((i) => i.cities > 30),
  key: keyOf,
  build: (i, d, rng, level = 'normal') => makeQuestion(rankSpec(i, d, BUCKETS[level](i, rng)), rng),
});

/** 1 位の都市になっている、京都市と正解以外の都市 */
const cityPool = ({ top: { city } }: KakeiItem, d: KakeiSource) =>
  [...new Set(items(d).map((x) => x.top.city))].filter((c) => c !== city && c !== KYOTO);

function topCityText(i: KakeiItem, notes: string) {
  const { item, cities, kyotoRank, kyotoValue, unit, top } = i;
  return {
    prompt: `「${item}」の 1 世帯あたり${measureLabel(i)}が ${cities}市中 1 位の都市は？`,
    explanation: `1位は${top.city}（${valueText(top.value, unit)}）、京都市は ${kyotoRank}位（${valueText(kyotoValue, unit)}）。${notes}`,
  };
}

function topCitySpec(i: KakeiItem, d: KakeiSource, rng: Rng): QuestionSpec {
  const { top } = i;
  return {
    ...baseSpec('kakei.topCity', keyOf(i), top.city, SOURCES),
    ...topCityText(i, noteOf(d)),
    distractors: [KYOTO, ...shuffle(cityPool(i, d), rng)],
  };
}

const topCity = defineTemplate<KakeiItem>({
  id: 'kakei.topCity',
  needs: 'kakei',
  candidates: (d) => items(d).filter((i) => i.kyotoRank >= 2 && i.kyotoRank <= 3),
  key: keyOf,
  build: (i, d, rng) => makeQuestion(topCitySpec(i, d, rng), rng),
});

export const KAKEI_TEMPLATES: AnyTemplate[] = [first, rank, topCity];
