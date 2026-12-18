// 難易度（かんたん・ふつう・むずかしい）による作り分けの規則。
// 型は全段階で同じ。難しさは「選択肢の紛らわしさ」と「題材の有名さ」で変える。
import type { Kanko, SangyoIndicator } from '../../data/types';
import { MODES } from '../game';
import { LEVELS, type Datasets, type Level, type Question } from '../question';
import { mulberry32 } from '../lib/rng';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { kakei, kanko, meisho, meta, omiyage, shaji } from '../testing/fixtures';
import { describeEach } from '../testing/cases';
import type { AnyTemplate } from './shared/common';
import { KAKEI_TEMPLATES } from './kakei';
import { distanceKm, KANKO_TEMPLATES, wardCentroids } from './kanko';
import { MEISHO_TEMPLATES } from './meisho';
import { OMIYAGE_TEMPLATES } from './omiyage';
import { SANGYO_TEMPLATES } from './sangyo';
import { SHAJI_TEMPLATES } from './shaji';

const ALL = [
  ...OMIYAGE_TEMPLATES,
  ...MEISHO_TEMPLATES,
  ...KAKEI_TEMPLATES,
  ...KANKO_TEMPLATES,
  ...SHAJI_TEMPLATES,
  ...SANGYO_TEMPLATES,
];
const t = (id: string) => ALL.find((x) => x.id === id)!;

const isQuestion = (q: Question | null): q is Question => q !== null;
const seeds = (n: number) => Array.from({ length: n }, (_, s) => s);

/** seed を 0〜n-1 と変えて作り、作れた問題だけを返す */
const built = (id: string, e: unknown, d: Datasets, level: Level, n: number) =>
  seeds(n)
    .map((s) => t(id).build(e, d, mulberry32(s), level))
    .filter(isQuestion);

/** seed を変えて作れた問題を集める */
function many(id: string, e: unknown, d: Datasets, level: Level, n = 30): Question[] {
  const out = built(id, e, d, level, n);
  expect(out.length, `${id}/${level} が 1 問も作れない`).toBeGreaterThan(0);
  return out;
}
const wrongs = (q: Question) => q.choices.filter((_, i) => i !== q.answerIndex);

// ---------- フィクスチャ ----------

const omiyageItems = [
  omiyage({
    id: 'o1',
    name: '洲浜',
    kana: 'すはま',
    description:
      '大豆の粉に砂糖と水飴を加えて練った菓子。州浜の形にちなむ。古くからの京菓子である。',
  }),
  omiyage({ id: 'o2', name: '粽', kana: 'ちまき' }),
  omiyage({ id: 'o3', name: '香', kana: 'こう' }),
  omiyage({ id: 'o4', name: '香煎', kana: 'こうせん' }),
  omiyage({ id: 'o5', name: '五色豆', kana: 'ごしきまめ' }),
  omiyage({ id: 'o6', name: '京扇子', kana: 'きょうせんす', genre: 'kogei' }),
  omiyage({ id: 'o7', name: '京人形', kana: 'きょうにんぎょう', genre: 'kogei' }),
  omiyage({ id: 'o8', name: '京漆器', kana: 'きょうしっき', genre: 'kogei' }),
  omiyage({ id: 'o9', name: '京うちわ', kana: 'きょううちわ', genre: 'kogei' }),
];

const ERAS = ['飛鳥', '奈良', '平安', '鎌倉', '南北朝', '室町', '桃山', '江戸'];
const meishoItems = [
  ...ERAS.map((era, i) =>
    meisho({ id: `m${i}`, name: `寺${i}\u3000本堂`, era, designation: '重要文化財', ward: '東山' }),
  ),
  meisho({
    id: 'c1',
    name: '化野',
    kana: 'あだしの',
    genre: 'chimei',
    description: '嵯峨の奥の地名。',
  }),
  meisho({
    id: 'c2',
    name: '先斗町',
    kana: 'ぽんとちょう',
    genre: 'chimei',
    description: '鴨川西岸の花街。',
  }),
  meisho({
    id: 'c3',
    name: '粟田口',
    kana: 'あわたぐち',
    genre: 'chimei',
    description: '京の七口の一つ。',
  }),
  meisho({
    id: 'c4',
    name: '一乗寺',
    kana: 'いちじょうじ',
    genre: 'chimei',
    description: '左京区の地名。',
  }),
];

// 区の中心は観光施設の座標の平均で決まる（区ごとに 1 件ずつ置く）
const WARD_POS: [string, number, number][] = [
  ['北', 35.05, 135.75],
  ['上京', 35.03, 135.755],
  ['左京', 35.05, 135.79],
  ['中京', 35.01, 135.76],
  ['東山', 34.99, 135.78],
  ['下京', 34.99, 135.76],
  ['南', 34.97, 135.75],
  ['右京', 35.02, 135.7],
  ['伏見', 34.94, 135.77],
  ['山科', 34.98, 135.82],
  ['西京', 34.98, 135.68],
];
const kankoItems = [
  ...WARD_POS.map(([ward, lat, lon], i) =>
    kanko({ id: `w${i}`, name: `${'甲乙丙丁戊己庚辛壬癸子'[i]}寺`, ward: ward as never, lat, lon }),
  ),
  kanko({ id: 'k1', name: '清水寺', lat: 34.9949, lon: 135.785, ward: '東山' }),
  kanko({ id: 'k2', name: '高台寺', lat: 35.0006, lon: 135.7809, ward: '東山' }),
  kanko({ id: 'k3', name: '八坂神社', lat: 35.0037, lon: 135.7786, ward: '東山' }),
  kanko({ id: 'k4', name: '知恩院', lat: 35.0054, lon: 135.7832, ward: '東山' }),
  kanko({ id: 'k5', name: '平安神宮', lat: 35.016, lon: 135.7824, ward: '左京' }),
  kanko({ id: 'k6', name: '銀閣寺', lat: 35.027, lon: 135.7982, ward: '左京' }),
  kanko({ id: 'k7', name: '金閣寺', lat: 35.0394, lon: 135.7292, ward: '北' }),
  kanko({ id: 'k8', name: '東福寺', lat: 34.9767, lon: 135.7738, ward: '東山' }),
  kanko({ id: 'k9', name: '三十三間堂', lat: 34.9879, lon: 135.7717, ward: '東山' }),
  kanko({ id: 'k10', name: '南禅寺', lat: 35.0113, lon: 135.7944, ward: '左京' }),
  kanko({ id: 'k11', name: '大覚寺', lat: 35.0285, lon: 135.6782, ward: '右京' }),
  kanko({ id: 'k12', name: '醍醐寺', lat: 34.951, lon: 135.8193, ward: '伏見' }),
  kanko({ id: 'k13', name: '京料理　ある店', lat: 35.004, lon: 135.775, ward: '東山' }),
];

const kakeiItems = [
  kakei({ item: '牛肉', kyotoRank: 1, top: { city: '京都市', value: 1 } }),
  ...['A', 'B', 'C', 'D'].map((x, i) =>
    kakei({ item: `近${x}`, kyotoRank: 2 + i, top: { city: '神戸市', value: 9 } }),
  ),
  ...['E', 'F', 'G', 'H'].map((x, i) =>
    kakei({ item: `中${x}`, kyotoRank: 27 + i, top: { city: '金沢市', value: 9 } }),
  ),
  ...['I', 'J', 'K', 'L'].map((x, i) =>
    kakei({ item: `遠${x}`, kyotoRank: 41 + i, top: { city: '静岡市', value: 9 } }),
  ),
  kakei({ item: 'パン', kyotoRank: 20, top: { city: '神戸市', value: 9 } }),
];

const shajiItems = [
  shaji({
    qid: 'S1',
    name: '清水寺',
    lat: 34.9949,
    lon: 135.785,
    sitelinks: 77,
    worldHeritage: true,
  }),
  shaji({
    qid: 'S2',
    name: '鹿苑寺',
    lat: 35.0394,
    lon: 135.7292,
    sitelinks: 57,
    worldHeritage: true,
  }),
  shaji({ qid: 'S3', name: '南禅寺', lat: 35.0113, lon: 135.7944, sitelinks: 22 }),
  shaji({ qid: 'S4', name: '知恩院', lat: 35.0054, lon: 135.7832, sitelinks: 20 }),
  shaji({ qid: 'S5', name: '東福寺', lat: 34.9767, lon: 135.7738, sitelinks: 23 }),
  shaji({ qid: 'S6', name: '大徳寺', lat: 35.0441, lon: 135.7461, sitelinks: 20 }),
  shaji({ qid: 'S7', name: '高台寺', lat: 35.0006, lon: 135.7809, sitelinks: 8 }),
  shaji({ qid: 'S8', name: '六波羅蜜寺', lat: 34.9965, lon: 135.7733, sitelinks: 4 }),
  shaji({ qid: 'S9', name: '安祥寺', lat: 34.9945, lon: 135.8133, sitelinks: 2 }),
  shaji({ qid: 'S10', name: '西方寺', lat: 35.06, lon: 135.73, sitelinks: 1 }),
  shaji({ qid: 'S11', name: '浄土寺', lat: 35.02, lon: 135.79, sitelinks: 1 }),
  shaji({ qid: 'S12', name: '正法寺', lat: 34.99, lon: 135.79, sitelinks: 0 }),
];

const prefs = [
  '兵庫県',
  '京都府',
  '新潟県',
  '秋田県',
  '山形県',
  '福島県',
  '長野県',
  '広島県',
  '山口県',
  '佐賀県',
];
const sake: SangyoIndicator = {
  id: 'sake',
  label: '清酒',
  unit: 'kl',
  period: '令和6年',
  source: 'nta-sake',
  values: prefs.map((pref, i) => ({ pref, value: 100 - i * 10 })),
};

const d: Datasets = {
  omiyage: { meta: [meta('kyoto-navi')], items: omiyageItems },
  meisho: { meta: [meta('kyoto-navi')], items: meishoItems },
  kanko: { meta: [meta('kyoto-kanko')], items: kankoItems },
  kakei: { meta: [meta('kakei')], period: '2023年～2025年平均', items: kakeiItems },
  shaji: { meta: [meta('wikidata'), meta('commons')], items: shajiItems },
  sangyo: { meta: [meta('nta-sake')], indicators: [sake] },
};
const SOURCES = ['kyoto-navi', 'kyoto-kanko', 'kakei', 'wikidata', 'commons', 'nta-sake', 'gsi'];

// ---------- 共通 ----------

function threeLevels(): void {
  expect(LEVELS).toEqual(['easy', 'normal', 'hard']);
}

/** 最初の出題対象で、難易度を省略した問題と「ふつう」の問題が同じ（対象が無ければ何もしない） */
function expectDefaultNormal(tpl: AnyTemplate): void {
  for (const e of tpl.candidates(d).slice(0, 1))
    expect(tpl.build(e, d, mulberry32(7))).toEqual(tpl.build(e, d, mulberry32(7), 'normal'));
}

function defaultIsNormal(): void {
  for (const tpl of ALL) expectDefaultNormal(tpl);
}

function expectIfBuilt(q: Question | null): void {
  if (q) expectWellFormed(q, SOURCES);
}

function expectTemplateWellFormed(tpl: AnyTemplate, level: Level): void {
  for (const e of tpl.candidates(d, level)) expectIfBuilt(tpl.build(e, d, mulberry32(3), level));
}

function allWellFormed(): void {
  for (const level of LEVELS) for (const tpl of ALL) expectTemplateWellFormed(tpl, level);
}

// ---------- お土産・名所 ----------

/** 誤答 ws は、どれも pool の中で genre 以外の種類 */
function expectOtherGenre(ws: string[], pool: { name: string; genre: string }[], genre: string) {
  for (const w of ws) expect(pool.find((o) => o.name === w)!.genre).not.toBe(genre);
}

function easyOtherOmiyage(): void {
  for (const q of many('omiyage.describe', omiyageItems[0], d, 'easy'))
    expectOtherGenre(wrongs(q), omiyageItems, 'meibutsu');
}

function hardFirstSentence(): void {
  for (const q of many('omiyage.describe', omiyageItems[0], d, 'hard'))
    expect(q.quote!.replace(/。$/, '')).not.toContain('。');
}

function easyOtherMeisho(): void {
  for (const q of many('meisho.describe', meishoItems[0], d, 'easy'))
    expectOtherGenre(wrongs(q), meishoItems, 'kenzobutsu');
}

const lenOf = (s: string) => [...s].length;

function kanaLengths(): void {
  for (const q of many('omiyage.kana', omiyageItems[0], d, 'easy'))
    for (const w of wrongs(q)) expect(Math.abs(lenOf(w) - 3)).toBeGreaterThanOrEqual(2);
  for (const q of many('omiyage.kana', omiyageItems[0], d, 'hard'))
    for (const w of wrongs(q)) expect(Math.abs(lenOf(w) - 3)).toBeLessThanOrEqual(1);
}

/** 江戸（ERAS の 7 番目）から 2 時代以上離れている */
function expectErasApart(ws: string[]): void {
  for (const w of ws) expect(7 - ERAS.indexOf(w.replace('時代', ''))).toBeGreaterThanOrEqual(2);
}

function eraDistance(): void {
  const edo = meishoItems[7]; // 江戸
  for (const q of many('meisho.era', edo, d, 'easy')) expectErasApart(wrongs(q));
  for (const q of many('meisho.era', edo, d, 'hard'))
    expect(wrongs(q).sort()).toEqual(['南北朝時代', '室町時代', '桃山時代'].sort());
}

/** 区の中心 c で、東山区から区 w（「〇〇区」）までの距離 */
const fromHigashiyama = (c: Map<string, { lat: number; lon: number }>) => (w: string) =>
  distanceKm(c.get('東山' as never)!, c.get(w.replace('区', '') as never)!);

function wardDistance(): void {
  const dist = fromHigashiyama(wardCentroids(d));
  const easy = many('kanko.ward', kankoItems[11], d, 'easy').flatMap(wrongs).map(dist);
  const hard = many('kanko.ward', kankoItems[11], d, 'hard').flatMap(wrongs).map(dist);
  expect(Math.max(...hard)).toBeLessThan(Math.min(...easy));
}

const namesOf = (xs: readonly { name: string }[]) => xs.map((x) => x.name);

function landmarksOnly(): void {
  for (const level of LEVELS)
    expect(namesOf(t('kanko.ward').candidates(d, level))).not.toContain('京料理　ある店');
}

// ---------- 家計調査 ----------

const kakeiRank = (w: string) => kakeiItems.find((i) => i.item === w)!.kyotoRank;

function firstByRank(): void {
  for (const q of many('kakei.first', kakeiItems[0], d, 'easy'))
    for (const w of wrongs(q)) expect(kakeiRank(w)).toBeGreaterThanOrEqual(40);
  for (const q of many('kakei.first', kakeiItems[0], d, 'hard'))
    for (const w of wrongs(q)) expect(kakeiRank(w)).toBeLessThanOrEqual(5);
}

function expectHalves(q: Question): void {
  const { choices } = q;
  expect([...choices].sort()).toEqual(['1〜26位', '27〜52位']);
  expect(answerOf(q)).toBe('1〜26位');
}

function expectNearRank(q: Question): void {
  expect(answerOf(q)).toBe('20位');
  for (const w of wrongs(q)) expect(Math.abs(Number.parseInt(w, 10) - 20)).toBeLessThanOrEqual(3);
}

function rankChoices(): void {
  const pan = kakeiItems[kakeiItems.length - 1]; // 20 位
  for (const q of many('kakei.rank', pan, d, 'easy')) expectHalves(q);
  for (const q of many('kakei.rank', pan, d, 'hard')) expectNearRank(q);
}

// ---------- 観光施設 ----------

const KIYOMIZU = kankoItems[11];

/** from から、名前が w の観光施設までの距離 */
const kankoKm = (from: Kanko) => (w: string) =>
  distanceKm(
    from,
    kankoItems.find((k) => k.name === w)!,
  );
const fromKiyomizu = kankoKm(KIYOMIZU);

function expectWithin(v: number, min: number, max: number): void {
  expect(v).toBeGreaterThanOrEqual(min);
  expect(v).toBeLessThanOrEqual(max);
}

function aerialDistance(): void {
  for (const q of many('kanko.aerial', KIYOMIZU, d, 'easy'))
    for (const w of wrongs(q)) expect(fromKiyomizu(w)).toBeGreaterThanOrEqual(5);
  for (const q of many('kanko.aerial', KIYOMIZU, d, 'hard'))
    for (const w of wrongs(q)) expectWithin(fromKiyomizu(w), 1.5, 4);
}

function expectEasyNearest(q: Question): void {
  const a = fromKiyomizu(answerOf(q));
  for (const w of wrongs(q)) expect(fromKiyomizu(w)).toBeGreaterThanOrEqual(a * 3);
}

function expectHardNearest(q: Question): void {
  const a = fromKiyomizu(answerOf(q));
  for (const w of wrongs(q)) expectWithin(fromKiyomizu(w), a * 1.6, Math.max(3, a * 2.5));
}

function nearestRatio(): void {
  for (const q of many('kanko.nearest', KIYOMIZU, d, 'easy')) expectEasyNearest(q);
  for (const q of many('kanko.nearest', KIYOMIZU, d, 'hard')) expectHardNearest(q);
}

// ---------- 寺社 ----------

const photoFame = (level: Level) =>
  t('shaji.photo')
    .candidates(d, level)
    .map((s: { sitelinks: number }) => s.sitelinks);

function fameByLevel(): void {
  expect(Math.min(...photoFame('easy'))).toBeGreaterThanOrEqual(10);
  expect(Math.min(...photoFame('normal'))).toBeGreaterThanOrEqual(3);
  expect(photoFame('hard').length).toBe(shajiItems.length);
}

const shajiKm = (w: string) =>
  distanceKm(
    shajiItems[0],
    shajiItems.find((s) => s.name === w)!,
  );

function hardNearbyShaji(): void {
  for (const q of many('shaji.photo', shajiItems[0], d, 'hard'))
    for (const w of wrongs(q)) expectWithin(shajiKm(w), 0.5, 3);
}

const shajiFame = (w: string) => shajiItems.find((s) => s.name === w)!.sitelinks;

function heritageFame(): void {
  for (const q of many('shaji.worldHeritage', shajiItems[0], d, 'easy'))
    for (const w of wrongs(q)) expect(shajiFame(w)).toBeLessThanOrEqual(3);
  for (const q of many('shaji.worldHeritage', shajiItems[0], d, 'hard'))
    for (const w of wrongs(q)) expect(shajiFame(w)).toBeGreaterThanOrEqual(10);
}

// ---------- 産業 ----------

const prefOrder = (p: string) => prefs.indexOf(p) + 1;

function firstPrefs(): void {
  for (const q of many('sangyo.first', sake, d, 'easy'))
    for (const w of wrongs(q)) expect(prefOrder(w)).toBeGreaterThan(5);
  for (const q of many('sangyo.first', sake, d, 'hard'))
    for (const w of wrongs(q)) expect(prefOrder(w)).toBeLessThanOrEqual(4);
}

const rankGap = (w: string) => Math.abs(Number.parseInt(w, 10) - 2);

function expectFarRanks(q: Question): void {
  expect(answerOf(q)).toBe('2位');
  for (const w of wrongs(q)) expect(rankGap(w)).toBeGreaterThanOrEqual(5);
}

function kyotoRankGap(): void {
  for (const q of many('sangyo.kyotoRank', sake, d, 'easy')) expectFarRanks(q);
  for (const q of many('sangyo.kyotoRank', sake, d, 'hard'))
    for (const w of wrongs(q)) expect(rankGap(w)).toBeLessThanOrEqual(2);
}

// ---------- モード ----------

const sortedIds = (xs: readonly { id: string }[]) => xs.map((x) => x.id).sort();

function modesUseAll(): void {
  expect(MODES.map((m) => m.id)).toEqual(['easy', 'normal', 'hard', 'daily']);
  for (const m of MODES) expect(sortedIds(m.templates)).toEqual(sortedIds(ALL));
  expect(MODES.find((m) => m.id === 'daily')!.level).toBe('normal');
}

describeEach([
  [
    '難易度: 共通',
    [
      ['難易度は 3 段階', threeLevels],
      ['難易度を省略したら「ふつう」と同じ問題になる', defaultIsNormal],
      ['どの難易度でも、作った問題は正しい形', allWellFormed],
    ],
  ],
  [
    '説明文から名前を当てる',
    [
      ['かんたんは別の種類のものを誤答にする（お土産）', easyOtherOmiyage],
      ['むずかしいは引用を最初の 1 文だけにする', hardFirstSentence],
      ['かんたんは別の種類の名所を誤答にする（名所）', easyOtherMeisho],
    ],
  ],
  [
    '読み',
    [['かんたんは文字数が 2 以上違う読みを、むずかしいは 1 以内の読みを誤答にする', kanaLengths]],
  ],
  [
    '名所の時代',
    [['かんたんは 2 時代以上離れた時代、むずかしいは近い 3 時代を誤答にする', eraDistance]],
  ],
  [
    '何区？',
    [
      [
        'かんたんは遠い区、むずかしいは近い区を誤答にする（区の中心は観光施設の座標の平均）',
        wardDistance,
      ],
      ['観光施設の「何区？」は寺社などの名所だけ（店は出さない）', landmarksOnly],
    ],
  ],
  [
    '京都市が 1 位の品目',
    [['かんたんは京都市が 40 位以下、むずかしいは 2〜5 位の品目を誤答にする', firstByRank]],
  ],
  [
    '京都市の順位',
    [
      [
        'かんたんは上半分か下半分の 2 択、むずかしいは順位そのものの 4 択（前後 3 位以内）',
        rankChoices,
      ],
    ],
  ],
  [
    '航空写真',
    [['かんたんは 5km 以上離れた施設、むずかしいは 1.5〜4km の施設を誤答にする', aerialDistance]],
  ],
  [
    'いちばん近い名所',
    [['かんたんは誤答が 3 倍以上遠く、むずかしいは誤答も近い（2.5 倍か 3km 以内）', nearestRatio]],
  ],
  [
    '寺社の写真',
    [
      ['かんたんは有名な寺社（言語版 10 以上）、ふつうは 3 以上、むずかしいは全部', fameByLevel],
      ['むずかしいは近く（3km 以内）の同じ種類の寺社を誤答にする', hardNearbyShaji],
    ],
  ],
  [
    '世界遺産の構成資産',
    [
      [
        'かんたんは無名な寺社（言語版 3 以下）、むずかしいは有名な寺社（10 以上）を誤答にする',
        heritageFame,
      ],
    ],
  ],
  [
    '全国 1 位の都道府県',
    [['かんたんは下位半分、むずかしいは 2〜4 位の都道府県を誤答にする', firstPrefs]],
  ],
  [
    '京都府の順位',
    [['かんたんは 5 位以上離れた順位、むずかしいは前後 2 位以内を誤答にする', kyotoRankGap]],
  ],
  [
    'モード',
    [['かんたん・ふつう・むずかしい・今日の5問の 4 つで、どれも全部の型を使う', modesUseAll]],
  ],
]);
