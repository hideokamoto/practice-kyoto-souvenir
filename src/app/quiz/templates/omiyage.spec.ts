import { mulberry32 } from '../lib/rng';
import { containsLoosely } from '../lib/text';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { meta, omiyage } from '../testing/fixtures';
import type { Datasets, Question } from '../question';
import { describeEach } from '../testing/cases';
import { OMIYAGE_TEMPLATES } from './omiyage';

const t = (id: string) => OMIYAGE_TEMPLATES.find((x) => x.id === id)!;

const data: Datasets = {
  omiyage: {
    meta: [meta('kyoto-navi')],
    items: [
      omiyage({
        id: '1',
        name: 'あぶり餅',
        kana: 'あぶりもち',
        description:
          '北区紫野、今宮神社の東門に面した茶店が平安後期から売る餅。竹串にさした餅をあぶり餅として白みそで食べる。',
      }),
      omiyage({ id: '2', name: '八ツ橋', kana: 'やつはし' }),
      omiyage({ id: '3', name: '五色豆', kana: 'ごしきまめ' }),
      omiyage({ id: '4', name: '洲浜', kana: 'すはま' }),
      omiyage({
        id: '5',
        name: '香煎',
        kana: 'こうせん',
        description: '炒り粉に香料をまぜた粉。五色豆と並ぶ名物。',
      }),
      omiyage({ id: '6', name: '京扇子', kana: 'きょうせんす', genre: 'kogei' }),
      omiyage({ id: '7', name: '京うちわ', kana: 'きょううちわ', genre: 'kogei' }),
    ],
  },
};

const ITEMS = data.omiyage!.items;
const describeTpl = t('omiyage.describe');
const kana = t('omiyage.kana');

/** あぶり餅と同じ種類（名物）のお土産 */
const MEIBUTSU = ['あぶり餅', '八ツ橋', '五色豆', '洲浜', '香煎'];

function expectMaskedQuote(quote: string | undefined): void {
  expect(quote).toContain('〇〇');
  expect(quote).not.toContain('あぶり');
}

function expectAburi(q: Question): void {
  const { quote, choices } = q;
  expectWellFormed(q, ['kyoto-navi']);
  expect(answerOf(q)).toBe('あぶり餅');
  expectMaskedQuote(quote);
  for (const c of choices) expect(MEIBUTSU).toContain(c);
}

function sameKindChoices(): void {
  for (let seed = 0; seed < 20; seed++)
    expectAburi(describeTpl.build(ITEMS[0], data, mulberry32(seed))!);
}

function expectKosen(q: Question): void {
  const { choices } = q;
  expect(answerOf(q)).toBe('香煎');
  expect(choices).not.toContain('五色豆');
}

function skipsQuotedNames(): void {
  for (let seed = 0; seed < 20; seed++)
    expectKosen(describeTpl.build(ITEMS[4], data, mulberry32(seed))!);
}

function noBlankPrompt(): void {
  const q = describeTpl.build(ITEMS[4], data, mulberry32(1))!;
  expect(q.quote).not.toContain('〇〇');
  expect(q.prompt).not.toContain('〇〇');
  expect(q.prompt).toContain('お土産');
}

function needsFourOfKind(): void {
  expect(describeTpl.candidates(data).map((o) => o.name)).not.toContain('京扇子');
}

function explanationUnmasked(): void {
  const q = describeTpl.build(ITEMS[0], data, mulberry32(1))!;
  expect(q.explanation).toContain('あぶり餅');
  expect(q.explanation).toContain('今宮神社');
}

function expectKanjiOnlyNames(names: string[]): void {
  expect(names).toEqual(expect.arrayContaining(['五色豆', '洲浜', '香煎', '京扇子']));
  expect(names).not.toContain('あぶり餅');
  expect(names).not.toContain('八ツ橋');
}

function expectSuhama(q: Question): void {
  const { prompt, choices } = q;
  expectWellFormed(q, ['kyoto-navi']);
  expect(answerOf(q)).toBe('すはま');
  expect(prompt).toContain('洲浜');
  for (const c of choices) expect(containsLoosely(c, '洲浜')).toBe(false);
}

function kanjiNamesAndReadings(): void {
  expectKanjiOnlyNames(kana.candidates(data).map((o) => o.name));
  expectSuhama(kana.build(ITEMS[3], data, mulberry32(2))!);
}

describeEach([
  [
    'omiyage.describe（説明文から名前を当てる）',
    [
      ['名前を伏せた説明文を引用し、同じ種類のお土産から選ばせる', sameKindChoices],
      ['引用に名前が出てくるお土産は誤答にしない', skipsQuotedNames],
      [
        '引用に伏せ字が無いとき（説明文に名前が出てこない）は「〇〇に当てはまる」と聞かない',
        noBlankPrompt,
      ],
      ['同じ種類が 4 つ未満の種類は出題対象にしない', needsFourOfKind],
      ['解説は伏せ字なしの説明文を含む', explanationUnmasked],
    ],
  ],
  [
    'omiyage.kana（読みを当てる）',
    [['漢字だけの名前が対象で、読みの選択肢から選ばせる', kanjiNamesAndReadings]],
  ],
]);
