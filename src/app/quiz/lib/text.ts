// 問題文を作るための文字列処理。答えが問題文に漏れていないかの判定もここで行う。

const SMALL_TO_LARGE: Record<string, string> = {
  ぁ: 'あ',
  ぃ: 'い',
  ぅ: 'う',
  ぇ: 'え',
  ぉ: 'お',
  っ: 'つ',
  ゃ: 'や',
  ゅ: 'ゆ',
  ょ: 'よ',
  ゎ: 'わ',
};

function kataToHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function hiraToKata(h: string): string {
  return String.fromCharCode(h.charCodeAt(0) + 0x60);
}

/** 比較用の正規化。全角半角・カタカナひらがな・小書き・空白の違いを吸収する。 */
export function normalize(s: string): string {
  return kataToHira(s.normalize('NFKC'))
    .replace(/[ぁぃぅぇぉっゃゅょゎ]/g, (c) => SMALL_TO_LARGE[c])
    .replace(/\s+/g, '')
    .toLowerCase();
}

const isNonEmpty = (s: string) => s.length > 0;

export function containsLoosely(haystack: string, needle: string): boolean {
  const n = normalize(needle);
  return isNonEmpty(n) && normalize(haystack).includes(n);
}

const LARGE_TO_SMALL = Object.fromEntries(Object.entries(SMALL_TO_LARGE).map(([s, l]) => [l, s]));

const isSingleChar = (s: string) => s.length === 1;
const escapeRegExp = (v: string) => v.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

/** ひらがな 1 文字の表記ゆれ（大書き・小書き、それぞれのひらがなとカタカナ）。 */
function kanaVariants(hira: string): string[] {
  const small = LARGE_TO_SMALL[hira];
  return (small ? [hira, small] : [hira]).flatMap((h) => [h, hiraToKata(h)]);
}

/** 1 文字の表記ゆれ。ひらがな 1 文字に正規化できる文字だけ、かなの表記ゆれを加える。 */
function variantsOf(c: string, hira: string): Set<string> {
  return new Set([c, ...(isSingleChar(hira) ? kanaVariants(hira) : [])]);
}

/** 1 文字について、表記ゆれ（ひらがな/カタカナ、小書き/大書き）をまとめた正規表現の断片を作る。 */
function charClass(c: string): string {
  const esc = [...variantsOf(c, normalize(c))].map(escapeRegExp);
  return esc.length === 1 ? esc[0] : `[${esc.join('')}]`;
}

const byLengthDesc = (a: string, b: string) => b.length - a.length;

function maskTerm(text: string, term: string, mark: string): string {
  return text.replace(new RegExp([...term].map(charClass).join(''), 'g'), mark);
}

function collapseMarks(text: string, mark: string): string {
  return text.replace(new RegExp(`(?:${mark})+`, 'g'), mark);
}

/** terms を長い順に伏せ字にする（表記ゆれも伏せる）。連続した伏せ字は 1 つにまとめる。 */
export function maskText(text: string, terms: readonly string[], mark = '〇〇'): string {
  const sorted = terms.filter((t) => t.length > 0).sort(byLengthDesc);
  return collapseMarks(
    sorted.reduce((out, t) => maskTerm(out, t, mark), text),
    mark,
  );
}

/** 括弧書き（「（銀閣寺）」「<…>」など） */
const PAREN = /[（(＜<][^）)＞>]*[）)＞>]/g;
const PAREN_INNER = /[（(＜<]([^）)＞>]+)[）)＞>]/g;
/** 名前を語に分ける区切り（空白・全角空白・読点・中黒） */
const SEPARATORS = /[\s\u3000、・]+/;

const stripParens = (part: string) => part.replace(PAREN, '');
const innerParens = (part: string) => [...part.matchAll(PAREN_INNER)].map((m) => m[1]);
const isMaskable = (s: string) => s.length >= 2;

/** 1 語から伏せる候補。括弧を除いた形、括弧の中、「の」の前後も伏せる。 */
function partTerms(part: string, bare: string): string[] {
  // 「貴船神社の桂」「音羽の滝」のような名前は「の」の前後も伏せる
  return [part, bare, ...innerParens(part), ...bare.split('の')];
}

function sourceTerms(src: string): string[] {
  return [src.trim(), ...src.split(SEPARATORS).flatMap((p) => partTerms(p, stripParens(p)))];
}

/** 名前と読みから、問題文で伏せる語の一覧（長い順）を作る。 */
export function maskTerms(name: string, kana: string): string[] {
  const terms = [name, kana].filter((src) => src !== '').flatMap(sourceTerms);
  return [...new Set(terms.filter(isMaskable))].sort(byLengthDesc);
}

const flatten = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();
const sentencesOf = (flat: string) => flat.match(/[^。]+。?/g) ?? [];
const truncate = (flat: string, max: number) => flat.slice(0, max) + (flat.length > max ? '…' : '');

/** 先頭から 1 文ずつつなげた文字列（1 文、2 文、…）。 */
function sentencePrefixes(sentences: readonly string[]): string[] {
  return sentences.map((_, i) => sentences.slice(0, i + 1).join(''));
}

/** 先頭から文の区切りで max 文字以内に収まるだけつなげる。1 文も収まらなければ空。 */
function fitSentences(sentences: readonly string[], max: number): string {
  return (
    sentencePrefixes(sentences)
      .filter((p) => p.length <= max)
      .at(-1) ?? ''
  );
}

function excerptFlat(flat: string, max: number): string {
  const out = fitSentences(sentencesOf(flat), max);
  return out === '' ? truncate(flat, max) : out.trim();
}

/** 文の区切りで max 文字以内に収める。最初の 1 文が長すぎるときは切って「…」を付ける。 */
export function excerpt(text: string, max = 120): string {
  return excerptFlat(flatten(text), max);
}

/** 最初の 1 文。長すぎるときは excerpt と同じく max 文字で切る。 */
export function firstSentence(text: string, max = 120): string {
  const flat = flatten(text);
  return excerpt(flat.match(/[^。]+。?/)?.[0] ?? '', max);
}
