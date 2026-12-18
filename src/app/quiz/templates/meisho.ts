import type { Meisho, MeishoGenre, Ward } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Datasets, Level } from '../question';
import { sample, shuffle, type Rng } from '../lib/rng';
import { containsLoosely, excerpt, firstSentence, maskTerms, maskText } from '../lib/text';
import {
  defineTemplate,
  describePrompt,
  kanaDistractors,
  KANJI_ONLY,
  memoByObject,
  type AnyTemplate,
} from './shared/common';
import { wardDistractors } from './shared/geo';

const SOURCES = ['kyoto-navi'];

const GENRE_NOUN: Record<MeishoGenre, string> = {
  kenzobutsu: '建造物',
  chokoku: '彫刻',
  kaiga: '絵画・書跡',
  kogeihin: '工芸品',
  meiboku: '名木',
  geino: '伝統芸能・風俗',
  bungaku: '作品（文学・映画）',
  shoku: '京の味',
  chimei: '地名',
  yama: '山',
  kawa: '川',
  mizu: '滝・井戸・名水',
  ike: '池',
  machinami: '町家・暮らしのことば',
  komainu: '狛犬・神使',
  kofun: '古墳',
  other: 'もの',
};

const ERAS = ['飛鳥', '奈良', '平安', '鎌倉', '南北朝', '室町', '桃山', '江戸'];

interface MeishoSource {
  meisho?: { items: Meisho[] };
}

const items = (d: MeishoSource) => d.meisho?.items ?? [];
const leadOf = (description: string) => `${description.split('。')[0]}。`;

/** 問題の対象と、正解・出典（どのテンプレートでも同じ形） */
function baseSpec(template: string, key: string, answer: string) {
  return { template, key, answer, sources: SOURCES };
}

const termsOf = (name: string, kana: string, base: string) => [
  ...maskTerms(name, kana),
  ...maskTerms(base, ''),
];
/** 説明文の名前・読み・施設名を伏せる */
const masked =
  (text: (description: string) => string) =>
  ({ description, name, kana, base }: Meisho) =>
    maskText(text(description), termsOf(name, kana, base));
const quoteOf = memoByObject(masked((s) => excerpt(s, 120)));
/** むずかしいは手がかりを減らすため、最初の 1 文だけを引用する。 */
const shortQuoteOf = memoByObject(masked((s) => firstSentence(s)));
const quoteFor = (m: Meisho, level: Level) => (level === 'hard' ? shortQuoteOf(m) : quoteOf(m));
const clueLength = (quote: string) => quote.replace(/〇〇/g, '').length;

/** 種類ごとの、所在する施設（base）の集合 */
function basesByGenre(all: readonly Meisho[]): Map<MeishoGenre, Set<string>> {
  const genres = [...new Set(all.map((m) => m.genre))];
  return new Map(
    genres.map((g) => [g, new Set(all.filter((m) => m.genre === g).map((m) => m.base))]),
  );
}

/** 誤答を 3 つ以上用意できる種類か（「その他」を除き、別の施設のものが 4 つ以上ある）。 */
function hasVariety(bases: Map<MeishoGenre, Set<string>>, m: Meisho): boolean {
  return m.genre !== 'other' && (bases.get(m.genre)?.size ?? 0) >= 4;
}

function describable(all: readonly Meisho[], bases: Map<MeishoGenre, Set<string>>): Meisho[] {
  return all.filter((m) => hasVariety(bases, m) && clueLength(quoteOf(m)) >= 8);
}

const describeCandidates = memoByObject((all: Meisho[]): Meisho[] =>
  describable(all, basesByGenre(all)),
);

const hardDescribeCandidates = memoByObject((all: Meisho[]): Meisho[] =>
  describeCandidates(all).filter((m) => clueLength(shortQuoteOf(m)) >= 8),
);

const describeCandidatesFor = (all: Meisho[], level: Level) =>
  level === 'hard' ? hardDescribeCandidates(all) : describeCandidates(all);

/** かんたんは別の種類（建造物なら山や地名）を誤答にして、種類で絞り込めるようにする */
const kindFilter = (level: Level, genre: MeishoGenre) =>
  level === 'easy'
    ? (x: Meisho) => x.genre !== genre && x.genre !== 'other'
    : (x: Meisho) => x.genre === genre;

/** 名前か施設名が引用に出ている（誤答にすると答えが分かる） */
const leaksInto = (quote: string, x: Meisho) =>
  containsLoosely(quote, x.name) || containsLoosely(quote, x.base);

/** key がまだ seen に無ければ覚えて true */
function firstSeen(seen: Set<string>, key: string): boolean {
  return !seen.has(key) && seen.add(key).has(key);
}

/** 同じ施設のものは 1 つだけ（正解と同じ施設のものは使わない）。 */
function onePerBase(xs: readonly Meisho[], answerBase: string): Meisho[] {
  const seen = new Set([answerBase]);
  return xs.filter((x) => firstSeen(seen, x.base));
}

function describeDistractors(m: Meisho, d: MeishoSource, quote: string, level: Level, rng: Rng) {
  const fits = kindFilter(level, m.genre);
  const eligible = shuffle(items(d), rng).filter((x) => fits(x) && !leaksInto(quote, x));
  return onePerBase(eligible, m.base).map((x) => x.name);
}

function describeText(m: Meisho, quote: string) {
  return {
    prompt: describePrompt(quote, GENRE_NOUN[m.genre]),
    quote,
    explanation: `「${m.name}」（${m.kana}）。${excerpt(m.description, 160)}`,
  };
}

const describeHead = (m: Meisho) => baseSpec('meisho.describe', m.id, m.name);

function describeSpec(m: Meisho, d: MeishoSource, rng: Rng, level: Level): QuestionSpec {
  const quote = quoteFor(m, level);
  return {
    ...describeHead(m),
    ...describeText(m, quote),
    distractors: describeDistractors(m, d, quote, level, rng),
  };
}

const describe = defineTemplate<Meisho>({
  id: 'meisho.describe',
  needs: 'meisho',
  candidates: (d, level = 'normal') =>
    d.meisho ? describeCandidatesFor(d.meisho.items, level) : [],
  key: (m) => m.id,
  build: (m, d, rng, level = 'normal') => makeQuestion(describeSpec(m, d, rng, level), rng),
});

/** 時代 era の誤答候補を選ぶ規則。byGap は近い時代から並べたもの。 */
type EraPick = (byGap: string[], gap: (e: string) => number, rng: Rng) => string[];

// 近い時代ほど紛らわしい。かんたんは 2 時代以上離れたものから 3 つ、
// ふつうは近い 4 つから 3 つ、むずかしいはいちばん近い 3 つ
const ERA_PICK: Record<Level, EraPick> = {
  easy: (byGap, gap, rng) =>
    sample(
      byGap.filter((e) => gap(e) >= 2),
      3,
      rng,
    ),
  normal: (byGap, _gap, rng) => sample(byGap.slice(0, 4), 3, rng),
  hard: (byGap) => byGap.slice(0, 3),
};

const eraGap = (era: string) => (e: string) => Math.abs(ERAS.indexOf(e) - ERAS.indexOf(era));

const otherEras = (era: string) => ERAS.filter((e) => e !== era);

/** era 以外の時代を、近い順に並べる（同じ近さの中はシャッフル順） */
function erasByGap(era: string, gap: (e: string) => number, rng: Rng): string[] {
  return shuffle(otherEras(era), rng).sort((a, b) => gap(a) - gap(b));
}

function eraDistractors(era: string, level: Level, rng: Rng): string[] {
  const gap = eraGap(era);
  return ERA_PICK[level](erasByGap(era, gap, rng), gap, rng);
}

function eraText(m: Meisho) {
  const what = m.genre === 'kenzobutsu' ? '建築' : '作';
  return {
    prompt: `「${m.name}」は何時代の${what}？`,
    explanation: `京都観光Navi の説明文：「${leadOf(m.description)}」`,
  };
}

function eraSpec(m: Meisho, rng: Rng, level: Level): QuestionSpec {
  const { id, era } = m;
  return {
    ...baseSpec('meisho.era', id, `${era}時代`),
    ...eraText(m),
    distractors: eraDistractors(era!, level, rng).map((e) => `${e}時代`),
  };
}

const era = defineTemplate<Meisho>({
  id: 'meisho.era',
  needs: 'meisho',
  candidates: (d) => items(d).filter((m) => m.era !== null && ERAS.includes(m.era)),
  key: (m) => m.id,
  build: (m, _d, rng, level = 'normal') => makeQuestion(eraSpec(m, rng, level), rng),
});

function designationText(m: Meisho) {
  return {
    prompt: `「${m.name}」の文化財の指定は？`,
    explanation: `京都観光Navi の説明文：「${leadOf(m.description)}」（指定は 2021年3月時点のデータによります）`,
  };
}

/** 国宝か重要文化財かの 2 択 */
const twoChoices = (designation: string) => ({
  distractors: [designation === '国宝' ? '重要文化財' : '国宝'],
  minChoices: 2,
});

function designationSpec(m: Meisho): QuestionSpec {
  const { id, designation } = m;
  return {
    ...baseSpec('meisho.designation', id, designation!),
    ...designationText(m),
    ...twoChoices(designation!),
  };
}

const designation = defineTemplate<Meisho>({
  id: 'meisho.designation',
  needs: 'meisho',
  candidates: (d) =>
    items(d).filter((m) => m.designation !== null && !/国宝|重文|重要文化財/.test(m.name)),
  key: (m) => m.id,
  build: (m, _d, rng) => makeQuestion(designationSpec(m), rng),
});

const KANA_GENRES: MeishoGenre[] = ['chimei', 'yama', 'kawa', 'mizu', 'ike', 'machinami', 'kofun'];

const kanaCandidates = (d: MeishoSource): Meisho[] =>
  items(d).filter((m) => KANA_GENRES.includes(m.genre) && KANJI_ONLY.test(m.name) && m.kana !== '');

/** 読みの誤答候補（自分以外の、読みの問題の対象の読み） */
function kanaPool(m: Meisho, d: MeishoSource): string[] {
  return kanaCandidates(d)
    .filter((x) => x.id !== m.id)
    .map((x) => x.kana);
}

function kanaText(m: Meisho) {
  return {
    prompt: `「${m.name}」の読みは？`,
    explanation: `「${m.name}」は「${m.kana}」と読みます。${excerpt(m.description, 100)}`,
  };
}

function kanaSpec(m: Meisho, pool: readonly string[], rng: Rng, level: Level): QuestionSpec {
  const { id, kana: answer } = m;
  return {
    ...baseSpec('meisho.kana', id, answer),
    ...kanaText(m),
    distractors: kanaDistractors(answer, pool, level, rng),
  };
}

const kana = defineTemplate<Meisho>({
  id: 'meisho.kana',
  needs: 'meisho',
  candidates: kanaCandidates,
  key: (m) => m.id,
  build: (m, d, rng, level = 'normal') =>
    makeQuestion(kanaSpec(m, kanaPool(m, d), rng, level), rng),
});

/** 名前に区名が入っていると答えが分かってしまうので除く（「北」「南」の 1 文字の区は判定しない）。 */
export function wardLeaks(name: string, ward: Ward): boolean {
  return isMultiChar(ward) && containsLoosely(name, ward);
}

const isMultiChar = (s: string) => s.length > 1;

/**
 * 区を問うのは、それ自体が場所であるものだけ。
 * 美術品などは寺社ではなく寄託先（京都国立博物館など）の住所が入っていることがある。
 */
const WARD_GENRES: MeishoGenre[] = [
  'kenzobutsu',
  'meiboku',
  'chimei',
  'yama',
  'kawa',
  'mizu',
  'ike',
  'komainu',
  'kofun',
];

function wardText(m: Meisho) {
  return {
    prompt: `「${m.name}」があるのは何区？`,
    explanation: `「${m.name}」は京都市${m.ward}区にあります（京都観光Navi の住所による）。`,
  };
}

function wardSpec(m: Meisho, d: Datasets, rng: Rng, level: Level): QuestionSpec {
  const { id, ward } = m;
  return {
    ...baseSpec('meisho.ward', id, `${ward}区`),
    ...wardText(m),
    distractors: wardDistractors(d, ward!, level, rng).map((w) => `${w}区`),
  };
}

const ward = defineTemplate<Meisho>({
  id: 'meisho.ward',
  needs: 'meisho',
  candidates: (d) =>
    items(d).filter(
      (m) => m.ward !== null && WARD_GENRES.includes(m.genre) && !wardLeaks(m.name, m.ward),
    ),
  key: (m) => m.id,
  build: (m, d, rng, level = 'normal') => makeQuestion(wardSpec(m, d, rng, level), rng),
});

export const MEISHO_TEMPLATES: AnyTemplate[] = [describe, era, designation, kana, ward];
