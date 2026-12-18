import type { Omiyage, OmiyageGenre } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Level } from '../question';
import { shuffle, type Rng } from '../lib/rng';
import { containsLoosely, excerpt, firstSentence, maskTerms, maskText } from '../lib/text';
import {
  countBy,
  defineTemplate,
  describePrompt,
  kanaDistractors,
  KANJI_ONLY,
  memoByObject,
  type AnyTemplate,
} from './shared/common';

const SOURCES = ['kyoto-navi'];

interface OmiyageSource {
  omiyage?: { items: Omiyage[] };
}

const items = (d: OmiyageSource) => d.omiyage?.items ?? [];

const quoteOf = memoByObject((o: Omiyage) =>
  maskText(excerpt(o.description, 120), maskTerms(o.name, o.kana)),
);
/** むずかしいは手がかりを減らすため、最初の 1 文だけを引用する。 */
const shortQuoteOf = memoByObject((o: Omiyage) =>
  maskText(firstSentence(o.description), maskTerms(o.name, o.kana)),
);
const quoteFor = (o: Omiyage, level: Level) => (level === 'hard' ? shortQuoteOf(o) : quoteOf(o));
const clueLength = (quote: string) => quote.replace(/〇〇/g, '').length;

/** 問題の対象と、正解・出典（どのテンプレートでも同じ形） */
function baseSpec(template: string, key: string, answer: string) {
  return { template, key, answer, sources: SOURCES };
}

/** 引用の手がかりが十分にあるか（むずかしいは最初の 1 文だけでも）。 */
function hasClues(o: Omiyage, level: Level): boolean {
  return clueLength(quoteOf(o)) >= 20 && (level !== 'hard' || clueLength(shortQuoteOf(o)) >= 15);
}

const genreCount = (perGenre: Map<string, number>, o: Omiyage) => perGenre.get(o.genre) ?? 0;

/** 誤答を 3 つ以上用意できる種類（同じ種類が 4 品以上）で、引用の手がかりが十分なもの。 */
function describable(all: readonly Omiyage[], perGenre: Map<string, number>, level: Level) {
  return all.filter((o) => genreCount(perGenre, o) >= 4 && hasClues(o, level));
}

function describeCandidates(all: readonly Omiyage[], level: Level): Omiyage[] {
  return describable(
    all,
    countBy(all, (o) => o.genre),
    level,
  );
}

/** かんたんは別の種類（名物なら工芸品）を誤答にして、種類で絞り込めるようにする */
const genreFilter = (level: Level, genre: OmiyageGenre) =>
  level === 'easy' ? (g: OmiyageGenre) => g !== genre : (g: OmiyageGenre) => g === genre;

function describePool(o: Omiyage, all: readonly Omiyage[], quote: string, level: Level) {
  const fits = genreFilter(level, o.genre);
  return all.filter((x) => x.id !== o.id && fits(x.genre) && !containsLoosely(quote, x.name));
}

function describeText(o: Omiyage, quote: string) {
  return {
    prompt: describePrompt(quote, 'お土産'),
    quote,
    explanation: `「${o.name}」（${o.kana}）。${excerpt(o.description, 160)}`,
  };
}

const describeHead = (o: Omiyage) => baseSpec('omiyage.describe', o.id, o.name);

function describeSpec(o: Omiyage, d: OmiyageSource, rng: Rng, level: Level): QuestionSpec {
  const quote = quoteFor(o, level);
  return {
    ...describeHead(o),
    ...describeText(o, quote),
    distractors: shuffle(describePool(o, items(d), quote, level), rng).map((x) => x.name),
  };
}

const describe = defineTemplate<Omiyage>({
  id: 'omiyage.describe',
  needs: 'omiyage',
  candidates: (d, level = 'normal') => describeCandidates(items(d), level),
  key: (o) => o.id,
  build: (o, d, rng, level = 'normal') => makeQuestion(describeSpec(o, d, rng, level), rng),
});

const kanaCandidates = (d: OmiyageSource): Omiyage[] =>
  items(d).filter((o) => KANJI_ONLY.test(o.name) && o.kana.length > 0);

/** 読みの誤答候補（自分以外の、読みの問題の対象の読み） */
function kanaPool(o: Omiyage, d: OmiyageSource): string[] {
  return kanaCandidates(d)
    .filter((x) => x.id !== o.id)
    .map((x) => x.kana);
}

function kanaText(o: Omiyage) {
  return {
    prompt: `「${o.name}」の読みは？`,
    explanation: `「${o.name}」は「${o.kana}」と読みます。${excerpt(o.description, 100)}`,
  };
}

function kanaSpec(o: Omiyage, pool: readonly string[], rng: Rng, level: Level): QuestionSpec {
  const { id, kana: answer } = o;
  return {
    ...baseSpec('omiyage.kana', id, answer),
    ...kanaText(o),
    distractors: kanaDistractors(answer, pool, level, rng),
  };
}

const kana = defineTemplate<Omiyage>({
  id: 'omiyage.kana',
  needs: 'omiyage',
  candidates: kanaCandidates,
  key: (o) => o.id,
  build: (o, d, rng, level = 'normal') =>
    makeQuestion(kanaSpec(o, kanaPool(o, d), rng, level), rng),
});

export const OMIYAGE_TEMPLATES: AnyTemplate[] = [describe, kana];
