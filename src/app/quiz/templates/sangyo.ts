import type { PrefValue, SangyoIndicator } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Level, Question } from '../question';
import { sample, shuffle, type Rng } from '../lib/rng';
import { baseSpec, defineTemplate, fmtNumber, type AnyTemplate } from './shared/common';

const KYOTO = '京都府';
const indicators = (d: { sangyo?: { indicators: SangyoIndicator[] } }) =>
  d.sangyo?.indicators ?? [];

const findPref = (values: PrefValue[], pref: string) => values.find((x) => x.pref === pref);

/** pref 以外に、v と同じ値の都道府県がある */
const isTied = (values: PrefValue[], pref: string, { value }: PrefValue) =>
  values.some((x) => x.pref !== pref && x.value === value);

const countAbove = (values: PrefValue[], { value }: PrefValue) =>
  values.filter((x) => x.value > value).length;

function rankAmong(values: PrefValue[], pref: string, v?: PrefValue): number | null {
  return !v || isTied(values, pref, v) ? null : 1 + countAbove(values, v);
}

/** 値の大きい順の順位。その都道府県が無いか、同じ値の都道府県があれば null。 */
export function prefRank(ind: SangyoIndicator, pref: string): number | null {
  const { values } = ind;
  return rankAmong(values, pref, findPref(values, pref));
}

const shortOf = (period: string) => period.split('（')[0];
/** 「令和8年10月1日現在（注記…）」→ 問題文用の「令和8年10月1日現在」 */
const shortPeriod = ({ period }: SangyoIndicator) => shortOf(period);
/** 注記があれば解説の末尾に付ける */
const periodNote = ({ period }: SangyoIndicator) =>
  period === shortOf(period) ? '' : `（${period}）`;

const sorted = (ind: SangyoIndicator) => [...ind.values].sort((a, b) => b.value - a.value);
const valText = (v: number, unit: string) => `${fmtNumber(v)}${unit}`;

const kyotoLine = (r: number | null, v: PrefValue | undefined, unit: string) =>
  r && v ? `京都府は ${r}位（${valText(v.value, unit)}）。` : '';

function kyotoText(ind: SangyoIndicator): string {
  const { values, unit } = ind;
  return kyotoLine(prefRank(ind, KYOTO), findPref(values, KYOTO), unit);
}

const withoutKyoto = (prefs: string[]) => prefs.filter((p) => p !== KYOTO);

/** 京都府が 1 位でなければ、京都府を必ず誤答に入れる */
const withKyoto = (topPref: string, others: string[], rng: Rng) =>
  topPref === KYOTO ? shuffle(others, rng) : [KYOTO, ...shuffle(withoutKyoto(others), rng)];

/** 誤答の選び方。s は値の大きい順、rest はその 2 位以下の都道府県名 */
type FirstPick = (s: PrefValue[], rest: string[], rng: Rng) => string[];

const FIRST_PICK: Record<Level, FirstPick> = {
  easy: (s, rest, rng) => shuffle(rest.slice(Math.max(4, Math.ceil(s.length / 2) - 1)), rng),
  normal: (s, rest, rng) => withKyoto(s[0].pref, rest.slice(0, 6), rng),
  hard: (_s, rest) => rest.slice(0, 3),
};

const restPrefs = (s: PrefValue[]) => s.slice(1).map((x) => x.pref);

/**
 * 「全国 1 位は？」の誤答にする都道府県（値の大きい順に並べたうちの 2 位以下）。
 * かんたんは 6 位以下かつ下半分、ふつうは 2〜7 位に京都府を加えたもの、むずかしいは 2〜4 位。
 */
function firstDistractors(s: PrefValue[], level: Level, rng: Rng): string[] {
  return FIRST_PICK[level](s, restPrefs(s), rng);
}

/** 1 位が単独で、都道府県が min 以上ある */
const hasSingleTop = (s: PrefValue[], min: number) => s.length >= min && s[0].value > s[1].value;

const firstable = (level: Level) => (i: SangyoIndicator) =>
  hasSingleTop(sorted(i), level === 'easy' ? 9 : 4);

function firstText(i: SangyoIndicator, { pref, value }: PrefValue) {
  const { label, unit } = i;
  return {
    prompt: `「${label}」（${shortPeriod(i)}）が全国 1 位の都道府県は？`,
    explanation: `1位は${pref}（${valText(value, unit)}）。${pref === KYOTO ? '' : kyotoText(i)}${periodNote(i)}`,
  };
}

function firstSpec(i: SangyoIndicator, top: PrefValue, distractors: string[]): QuestionSpec {
  const [{ id, source }, { pref }] = [i, top];
  return {
    ...baseSpec('sangyo.first', id, pref, [source]),
    ...firstText(i, top),
    distractors,
  };
}

function firstQuestion(i: SangyoIndicator, s: PrefValue[], level: Level, rng: Rng) {
  const [top] = s;
  return makeQuestion(firstSpec(i, top, firstDistractors(s, level, rng)), rng);
}

const first = defineTemplate<SangyoIndicator>({
  id: 'sangyo.first',
  needs: 'sangyo',
  candidates: (d, level = 'normal') => indicators(d).filter(firstable(level)),
  key: (i) => i.id,
  build: (i, _d, rng, level = 'normal') => firstQuestion(i, sorted(i), level, rng),
});

/** 誤答の順位の選び方。others は r 以外の順位、gap は r からの差 */
type RankPick = (others: number[], gap: (x: number) => number, rng: Rng) => number[];

const RANK_PICK: Record<Level, RankPick> = {
  easy: (others, gap, rng) =>
    sample(
      others.filter((x) => gap(x) >= 5),
      3,
      rng,
    ),
  normal: (others, gap, rng) =>
    sample(
      others.filter((x) => gap(x) <= 4),
      3,
      rng,
    ),
  hard: (others, gap, rng) =>
    shuffle(others, rng)
      .sort((a, b) => gap(a) - gap(b))
      .slice(0, 3),
};

const otherRanks = (r: number, n: number) =>
  Array.from({ length: n }, (_, k) => k + 1).filter((x) => x !== r);
const rankGap = (r: number) => (x: number) => Math.abs(x - r);

/**
 * 京都府の順位 r の誤答にする順位。かんたんは 5 位以上離れた順位、
 * ふつうは前後 4 位以内、むずかしいはいちばん近い 3 つ（前後 2 位以内）。
 */
function rankDistractors(r: number, n: number, level: Level, rng: Rng): number[] {
  return RANK_PICK[level](otherRanks(r, n), rankGap(r), rng);
}

/** 都道府県が 4 以上あり、京都府の順位が決まり、誤答の順位を 3 つ選べる */
const hasThreeRanks = (n: number, r: number | null, level: Level) =>
  n >= 4 && r !== null && rankDistractors(r, n, level, () => 0).length === 3;

const rankable = (level: Level) => (i: SangyoIndicator) => {
  const { values } = i;
  return hasThreeRanks(values.length, prefRank(i, KYOTO), level);
};

const topLine = ({ pref, value }: PrefValue, unit: string) =>
  pref === KYOTO ? '' : `1位は${pref}（${valText(value, unit)}）。`;

function rankText(i: SangyoIndicator) {
  const { label, unit } = i;
  const [top] = sorted(i);
  return {
    prompt: `京都府の「${label}」（${shortPeriod(i)}）は全国何位？`,
    explanation: `${kyotoText(i)}${topLine(top, unit)}${periodNote(i)}`,
  };
}

function rankSpec(i: SangyoIndicator, r: number, near: number[]): QuestionSpec {
  const { id, source } = i;
  return {
    ...baseSpec('sangyo.kyotoRank', id, `${r}位`, [source]),
    ...rankText(i),
    distractors: near.map((x) => `${x}位`),
  };
}

function rankQuestion(i: SangyoIndicator, r: number, level: Level, rng: Rng): Question | null {
  const { values } = i;
  return makeQuestion(rankSpec(i, r, rankDistractors(r, values.length, level, rng)), rng);
}

const kyotoRank = defineTemplate<SangyoIndicator>({
  id: 'sangyo.kyotoRank',
  needs: 'sangyo',
  candidates: (d, level = 'normal') => indicators(d).filter(rankable(level)),
  key: (i) => i.id,
  build: (i, _d, rng, level = 'normal') => rankQuestion(i, prefRank(i, KYOTO)!, level, rng),
});

export const SANGYO_TEMPLATES: AnyTemplate[] = [first, kyotoRank];
