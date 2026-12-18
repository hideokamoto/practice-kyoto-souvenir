import { mulberry32 } from '../lib/rng';
import { answerOf, expectWellFormed } from '../testing/invariants';
import { meisho, meta } from '../testing/fixtures';
import type { Datasets, Question } from '../question';
import { describeEach } from '../testing/cases';
import { MEISHO_TEMPLATES } from './meisho';

const t = (id: string) => MEISHO_TEMPLATES.find((x) => x.id === id)!;
const S = ['kyoto-navi'];

const items = [
  meisho({
    id: '1',
    name: '清水寺　本堂',
    kana: 'きよみずでら　ほんどう',
    description: '清水寺にある江戸時代初期建築の国宝建造物。寝殿造風の建物で舞台がある。',
    era: '江戸',
    designation: '国宝',
    ward: '東山',
  }),
  meisho({
    id: '2',
    name: '清水寺　仁王門',
    kana: 'きよみずでら　におうもん',
    description: '清水寺にある室町時代建築の重要文化財建造物。',
    era: '室町',
    designation: '重要文化財',
    ward: '東山',
  }),
  meisho({ id: '3', name: '大徳寺　法堂', era: '江戸', designation: '重要文化財', ward: '北' }),
  meisho({ id: '4', name: '東福寺　東司', era: '室町', designation: '重要文化財' }),
  meisho({ id: '5', name: '仁和寺　御影堂', era: '桃山', designation: '重要文化財', ward: '右京' }),
  meisho({ id: '6', name: '二条城　唐門', designation: '重要文化財', ward: '中京' }),
  meisho({
    id: '7',
    name: '法金剛院　木造阿弥陀如来坐像（重文）',
    designation: '重要文化財',
    genre: 'chokoku',
  }),
  meisho({ id: '8', name: '伏見稲荷大社　本殿', ward: '伏見' }),
  // 曼殊院（左京区）の絵画だが、住所は寄託先の京都国立博物館（東山区）になっている実例
  meisho({
    id: '9',
    name: '曼殊院　絹本著色不動明王像',
    genre: 'kaiga',
    designation: '重要文化財',
    ward: '東山',
  }),
  meisho({ id: '16', name: '仁和寺　医心方', genre: 'other', ward: '右京' }),
  meisho({
    id: '10',
    name: '化野',
    kana: 'あだしの',
    genre: 'chimei',
    description: '嵯峨の奥の地名。',
  }),
  meisho({
    id: '11',
    name: '先斗町',
    kana: 'ぽんとちょう',
    genre: 'chimei',
    description: '鴨川西岸の花街。',
  }),
  meisho({
    id: '12',
    name: '糺の森',
    kana: 'ただすのもり',
    genre: 'chimei',
    description: '下鴨神社の森。',
  }),
  meisho({
    id: '13',
    name: '粟田口',
    kana: 'あわたぐち',
    genre: 'chimei',
    description: '京の七口の一つ。',
  }),
  meisho({
    id: '14',
    name: '一乗寺',
    kana: 'いちじょうじ',
    genre: 'chimei',
    description: '左京区の地名。',
  }),
  meisho({
    id: '15',
    name: '犬矢来',
    kana: 'いぬやらい',
    genre: 'machinami',
    description: '町家の外壁の囲い。',
  }),
];
const data: Datasets = { meisho: { meta: [meta('kyoto-navi')], items } };

const describeTpl = t('meisho.describe');
const era = t('meisho.era');
const designation = t('meisho.designation');
const kana = t('meisho.kana');
const ward = t('meisho.ward');

const namesOf = (xs: readonly { name: string }[]) => xs.map((x) => x.name);

function expectHondo(q: Question): void {
  const { choices, quote, prompt } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('清水寺　本堂');
  expect(choices).not.toContain('清水寺　仁王門');
  expectQuoteWithoutBase(quote, prompt);
}

function expectQuoteWithoutBase(quote: string | undefined, prompt: string): void {
  expect(quote).not.toContain('清水寺');
  expect(prompt).toContain('建造物');
}

function otherBasesOnly(): void {
  for (let seed = 0; seed < 30; seed++)
    expectHondo(describeTpl.build(items[0], data, mulberry32(seed))!);
}

const noName = { ...items[0], description: '音羽山の中腹に建つ、舞台造りで知られる建物。' };
const d2 = {
  ...data,
  meisho: { ...data.meisho!, items: [noName, ...data.meisho!.items.slice(1)] },
};

function noBlankPrompt(): void {
  const q = describeTpl.build(noName, d2, mulberry32(1))!;
  expect(q.quote).not.toContain('〇〇');
  expect(q.prompt).not.toContain('〇〇');
  expect(q.prompt).toContain('建造物');
}

function skipsOtherAndRare(): void {
  const names = namesOf(describeTpl.candidates(data));
  expect(names).not.toContain('犬矢来');
  expect(names).toContain('化野');
}

function reusesCandidates(): void {
  const tpl = t('meisho.describe');
  expect(tpl.candidates(data)).toBe(tpl.candidates(data));
}

function expectEdoText(prompt: string, choices: string[], explanation: string): void {
  expect(prompt).toContain('清水寺　本堂');
  expect(prompt).toContain('建築');
  expect(choices.every((c) => c.endsWith('時代'))).toBe(true);
  expect(explanation).toContain('江戸時代初期建築の国宝建造物');
}

function expectEdo(q: Question): void {
  const { choices, prompt, explanation } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('江戸時代');
  expectEdoText(prompt, choices, explanation);
}

function eraAnswers(): void {
  expect(era.candidates(data).every((m) => m.era !== null)).toBe(true);
  expectEdo(era.build(items[0], data, mulberry32(3))!);
}

function expectKokuho(q: Question): void {
  const { choices, explanation } = q;
  expectWellFormed(q, S);
  expect([...choices].sort()).toEqual(['国宝', '重要文化財']);
  expect(answerOf(q)).toBe('国宝');
  expect(explanation).toContain('2021年');
}

function twoDesignations(): void {
  const names = namesOf(designation.candidates(data));
  expect(names).not.toContain('法金剛院　木造阿弥陀如来坐像（重文）');
  expectKokuho(designation.build(items[0], data, mulberry32(1))!);
}

const byName = (name: string) => items.find((m) => m.name === name)!;

function expectAdashino(q: Question): void {
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('あだしの');
}

function kanjiPlaceNames(): void {
  const names = namesOf(kana.candidates(data));
  expect(names).toEqual(expect.arrayContaining(['化野', '先斗町', '粟田口', '一乗寺']));
  expect(names).not.toContain('清水寺　本堂');
  expectAdashino(kana.build(byName('化野'), data, mulberry32(5))!);
}

function expectWardTargets(names: string[]): void {
  expect(names).toContain('清水寺　本堂');
  expect(names).not.toContain('伏見稲荷大社　本殿');
  // 美術品は寄託先の住所のことがあるので区を問わない
  expect(names).not.toContain('曼殊院　絹本著色不動明王像');
}

function expectHigashiyama(q: Question): void {
  const { choices } = q;
  expectWellFormed(q, S);
  expect(answerOf(q)).toBe('東山区');
  expect(choices.every((c) => c.endsWith('区'))).toBe(true);
}

function wardTargets(): void {
  const names = namesOf(ward.candidates(data));
  expectWardTargets(names);
  // 種類が分からないもの（other）も、所在が寺社の住所とは限らないので対象外
  expect(names).not.toContain('仁和寺　医心方');
  expectHigashiyama(ward.build(items[0], data, mulberry32(9))!);
}

describeEach([
  [
    'meisho.describe',
    [
      ['同じ種類で、施設（base）が違うものだけを誤答にする', otherBasesOnly],
      [
        '引用に伏せ字が無いとき（説明文に名前が出てこない）は「〇〇に当てはまる」と聞かない',
        noBlankPrompt,
      ],
      ['種類が other のものや、同じ種類が 4 施設に満たない種類は対象外', skipsOtherAndRare],
    ],
  ],
  [
    'meisho.describe の計算の使い回し',
    [
      [
        '同じデータなら出題対象の一覧を作り直さない（全件の伏せ字処理が重いため）',
        reusesCandidates,
      ],
    ],
  ],
  ['meisho.era', [['時代が取れているものだけが対象で、正解は「〇〇時代」', eraAnswers]]],
  [
    'meisho.designation',
    [['国宝か重要文化財かの 2 択。名前に「重文」等を含むものは対象外', twoDesignations]],
  ],
  ['meisho.kana', [['漢字だけの地名などの読みを当てる', kanjiPlaceNames]]],
  ['meisho.ward', [['区が取れていて、名前に区名が入っていないものが対象', wardTargets]]],
]);
