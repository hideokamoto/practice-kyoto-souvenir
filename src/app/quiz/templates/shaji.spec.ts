import { mulberry32 } from '../lib/rng';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { meta, shaji } from '../testing/fixtures';
import type { Datasets, Media, Question } from '../question';
import type { Shaji } from '../../data/types';
import { describeEach } from '../testing/cases';
import { distanceKm } from './kanko';
import { SHAJI_TEMPLATES } from './shaji';

const t = (id: string) => SHAJI_TEMPLATES.find((x) => x.id === id)!;
const S = ['wikidata', 'commons'];

const items = [
  shaji({
    qid: 'Q1',
    name: '清水寺',
    lat: 34.9949,
    lon: 135.785,
    ward: '東山',
    worldHeritage: true,
  }),
  shaji({
    qid: 'Q2',
    name: '地主神社',
    kind: 'jinja',
    lat: 34.9951,
    lon: 135.7853,
    worldHeritage: null,
  }),
  shaji({ qid: 'Q3', name: '高台寺', lat: 35.0006, lon: 135.7809 }), // 清水寺から約 0.7km
  shaji({ qid: 'Q4', name: '成就院', lat: 34.9948, lon: 135.7846 }), // 清水寺の塔頭（ごく近い）
  shaji({ qid: 'Q5', name: '南禅寺', lat: 35.0113, lon: 135.7944 }),
  shaji({ qid: 'Q6', name: '知恩院', lat: 35.0054, lon: 135.7832 }),
  shaji({ qid: 'Q7', name: '東福寺', lat: 34.9767, lon: 135.7738 }),
  shaji({ qid: 'Q8', name: '鹿苑寺', lat: 35.0394, lon: 135.7292, worldHeritage: true }),
  shaji({ qid: 'Q9', name: '八坂神社', kind: 'jinja', lat: 35.0037, lon: 135.7786 }),
  shaji({ qid: 'Q10', name: '平安神宮', kind: 'jinja', lat: 35.016, lon: 135.7824 }),
  shaji({ qid: 'Q11', name: '北野天満宮', kind: 'jinja', lat: 35.0312, lon: 135.7351 }),
  shaji({ qid: 'Q12', name: '写真なし寺', lat: 35.1, lon: 135.7, photo: null }),
];
const data: Datasets = { shaji: { meta: [meta('wikidata'), meta('commons')], items } };

const photoTpl = t('shaji.photo');
const heritage = t('shaji.worldHeritage');
const kiyomizu = items[0];

const byName = (name: string) => items.find((i) => i.name === name)!;
const namesOf = (xs: readonly { name: string }[]) => xs.map((x) => x.name);

function expectPhotoPrompt(prompt: string, media: Media | undefined): void {
  expect(prompt).toContain('寺');
  expect(media?.kind).toBe('photo');
}

/** 正解以外は清水寺から 0.5km 以上離れている */
function expectApart(c: string, s: Shaji): void {
  if (c !== '清水寺') expect(distanceKm(kiyomizu, s)).toBeGreaterThanOrEqual(0.5);
}

/** 選択肢 c は寺で、清水寺と同じ境内のものではない */
function expectTeraApart(c: string): void {
  const s = byName(c);
  const { kind } = s;
  expect(kind).toBe('tera');
  expectApart(c, s);
}

function expectKiyomizuPhoto(q: Question): void {
  const { prompt, media, choices } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('清水寺');
  expectPhotoPrompt(prompt, media);
  for (const c of choices) expectTeraApart(c);
}

function sameKindPhotos(): void {
  expect(namesOf(photoTpl.candidates(data))).not.toContain('写真なし寺');
  for (let seed = 0; seed < 30; seed++)
    expectKiyomizuPhoto(photoTpl.build(kiyomizu, data, mulberry32(seed))!);
}

function creditInExplanation(): void {
  const q = photoTpl.build(kiyomizu, data, mulberry32(1))!;
  expect(q.explanation).toContain('撮影者');
  expect(q.explanation).toContain('CC BY-SA 4.0');
}

function altWithoutName(): void {
  const q = photoTpl.build(kiyomizu, data, mulberry32(1))!;
  expect(q.media?.alt).not.toContain('清水寺');
}

const more = [
  ...items,
  shaji({ qid: 'Q20', name: '安養寺（中京区）', lat: 35.006, lon: 135.7655 }),
  shaji({ qid: 'Q21', name: '安養寺（東山区）', lat: 35.0035, lon: 135.7815 }),
];
const d2: Datasets = { shaji: { meta: [meta('wikidata'), meta('commons')], items: more } };

function sameNameApart(): void {
  for (let seed = 0; seed < 40; seed++) {
    const q = SHAJI_TEMPLATES[0].build(more[12], d2, mulberry32(seed))!;
    expect(q.choices).not.toContain('安養寺（東山区）');
  }
}

function expectKiyomizuHeritage(q: Question): void {
  const { choices } = q;
  expectWellFormed(q, ['wikidata']);
  expect(answerOf(q)).toBe('清水寺');
  expect(choices).not.toContain('地主神社');
  expect(choices).not.toContain('鹿苑寺');
}

function knownNonAssets(): void {
  expect(namesOf(heritage.candidates(data)).sort()).toEqual(['清水寺', '鹿苑寺']);
  for (let seed = 0; seed < 30; seed++)
    expectKiyomizuHeritage(heritage.build(kiyomizu, data, mulberry32(seed))!);
}

function listsAssets(): void {
  const q = heritage.build(items[7], data, mulberry32(1))!;
  expect(q.explanation).toContain('清水寺');
  expect(q.explanation).toContain('鹿苑寺');
}

function noInception(): void {
  expect(SHAJI_TEMPLATES.map((x) => x.id)).toEqual(['shaji.photo', 'shaji.worldHeritage']);
}

describeEach([
  [
    'shaji.photo（写真の寺社を当てる）',
    [
      ['写真があるものが対象で、同じ種類（寺なら寺）から選ばせる', sameKindPhotos],
      ['写真の作者とライセンスを解説に出す', creditInExplanation],
      ['画像の代替テキストに名前を入れない', altWithoutName],
    ],
  ],
  [
    'shaji.photo の同名の扱い',
    [
      [
        '区で区別した同名の寺社（安養寺（東山区）と安養寺（中京区））は同じ問題に並べない',
        sameNameApart,
      ],
    ],
  ],
  [
    'shaji.worldHeritage（世界遺産の構成資産）',
    [
      ['構成資産が正解、false と分かっているものだけが誤答（null は使わない）', knownNonAssets],
      ['解説に京都市内の構成資産の一覧を出す', listsAssets],
    ],
  ],
  [
    '創建年は出題しない',
    [['Wikidata の創建年は検証できないため、テンプレートを用意しない', noInception]],
  ],
]);
