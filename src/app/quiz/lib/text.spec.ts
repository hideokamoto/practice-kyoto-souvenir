import { containsLoosely, excerpt, firstSentence, maskTerms, maskText, normalize } from './text';
import { describeEach, type Case } from '../testing/cases';

function absorbsVariants(): void {
  expect(normalize('八ッ橋')).toBe(normalize('八ツ橋'));
  expect(normalize('キヨミズ デラ')).toBe(normalize('きよみずでら'));
  expect(normalize('ＡＢＣ　１')).toBe(normalize('abc1'));
}

function containsWithVariants(): void {
  expect(containsLoosely('名物の八ツ橋は', '八ッ橋')).toBe(true);
  expect(containsLoosely('清水寺にある', 'きよみずでら')).toBe(false);
}

function masksLongestFirst(): void {
  expect(maskText('慈照寺（銀閣寺）にある室町時代の銀閣', ['銀閣寺', '慈照寺', '銀閣'])).toBe(
    '〇〇（〇〇）にある室町時代の〇〇',
  );
  expect(maskText('八ツ橋は米粉の菓子', ['八ッ橋'])).toBe('〇〇は米粉の菓子');
}

function masksRegExpChars(): void {
  expect(maskText('a+b と (c)', ['a+b', '(c)'])).toBe('〇〇 と 〇〇');
}

const GINKAKU_TERMS = [
  '慈照寺（銀閣寺）',
  '慈照寺',
  '銀閣寺',
  '銀閣',
  'じしょうじ',
  'ぎんかくじ',
  'ぎんかく',
];

/** 前の語が後の語より短くない */
function expectLongestFirst(t: string[]): void {
  for (let i = 1; i < t.length; i++) expect(t[i - 1].length).toBeGreaterThanOrEqual(t[i].length);
}

function termsLongestFirst(): void {
  const t = maskTerms('慈照寺（銀閣寺）　銀閣', 'じしょうじ（ぎんかくじ）　ぎんかく');
  for (const w of GINKAKU_TERMS) expect(t).toContain(w);
  expectLongestFirst(t);
  expect(maskTerms('香', 'こう')).not.toContain('香');
}

function masksPrefix(): void {
  expect(maskTerms('貴船神社の桂', 'きふねじんじゃのかつら')).toContain('貴船神社');
}

function excerptsBySentence(): void {
  const t = 'あいうえお。かきくけこ。さしすせそ。';
  expect(excerpt(t, 12)).toBe('あいうえお。かきくけこ。');
  expect(excerpt(t, 3)).toBe('あいう…');
  expect(excerpt('改行\nを含む。', 100)).toBe('改行 を含む。');
}

function firstOnly(): void {
  expect(firstSentence('一つ目の文。\n二つ目の文。')).toBe('一つ目の文。');
  expect(firstSentence('句点のない文')).toBe('句点のない文');
}

function cutsLongSentence(): void {
  expect(firstSentence('あ'.repeat(200) + '。', 10)).toBe('あ'.repeat(10) + '…');
}

const SUITES: [string, Case[]][] = [
  ['normalize', [['カタカナ・小書き・全角半角・空白の違いを吸収する', absorbsVariants]]],
  ['containsLoosely', [['表記ゆれがあっても含むと判定する', containsWithVariants]]],
  [
    'maskText',
    [
      ['語を長い順に伏せ、表記ゆれも伏せる', masksLongestFirst],
      ['正規表現の記号を含む語でも壊れない', masksRegExpChars],
    ],
  ],
  [
    'maskTerms',
    [
      ['名前・別名・括弧内・読みを長い順に返し、1 文字の語は含めない', termsLongestFirst],
      ['「〇〇の△△」形式の名前は前半も伏せる（名木など）', masksPrefix],
    ],
  ],
  ['excerpt', [['文の区切りで max 文字以内に収め、少なくとも 1 文は返す', excerptsBySentence]]],
  [
    'firstSentence',
    [
      ['最初の 1 文だけを返す（改行は詰める）', firstOnly],
      ['1 文が長すぎるときは excerpt と同じく切る', cutsLongSentence],
    ],
  ],
];

describeEach(SUITES);
