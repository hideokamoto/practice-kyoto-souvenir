import type { Level, Template } from '../../question';
import { shuffle, type Rng } from '../../lib/rng';

// テンプレートは対象の型がばらばらなので、一覧にするときはこの型でまとめる。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTemplate = Template<any>;

export function defineTemplate<E>(t: Template<E>): Template<E> {
  return t;
}

/** 計算済みの値を、元のオブジェクトをキーに覚えておく。 */
class ObjectMemo<K extends object, R> {
  private readonly cache = new WeakMap<K, R>();

  constructor(private readonly fn: (k: K) => R) {}

  get(k: K): R {
    return this.cache.has(k) ? this.cache.get(k)! : this.compute(k);
  }

  private compute(k: K): R {
    const value = this.fn(k);
    this.cache.set(k, value);
    return value;
  }
}

/**
 * 元データのオブジェクトごとに 1 回だけ計算して覚えておく（データは読み込み後に変わらない）。
 * 全件の伏せ字処理のような重い計算を、出題のたびにやり直さないために使う。
 */
export function memoByObject<K extends object, R>(fn: (k: K) => R): (k: K) => R {
  const memo = new ObjectMemo(fn);
  return (k) => memo.get(k);
}

/** 問題の対象と、正解・出典（どのテンプレートでも同じ形） */
export function baseSpec(template: string, key: string, answer: string, sources: string[]) {
  return { template, key, answer, sources };
}

/** v が min 以上 max 以下か */
export function inRange(v: number, min: number, max: number): boolean {
  return v >= min && v <= max;
}

export function fmtNumber(n: number): string {
  return n.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
}

/** 文字列の配列を、指定したキーでグループ分けした件数にする。 */
export function countBy<T>(xs: readonly T[], key: (x: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
}

/** 説明文の引用から名前を当てる問題の問い。引用に伏せ字が無ければ「〇〇に当てはまる」とは聞かない。 */
export function describePrompt(quote: string, noun: string): string {
  return quote.includes('〇〇')
    ? `京都観光Navi の説明文です。〇〇に当てはまる${noun}は？`
    : `京都観光Navi の説明文です。説明されている${noun}は？`;
}

export const KANJI_ONLY = /^[一-鿿々ヶ]+$/;

const len = (s: string) => [...s].length;
const lenDiff = (k: string, answer: string) => Math.abs(len(k) - len(answer));
/** 頭の文字が正解と同じ読みを前にする並べ方 */
const sameHeadFirst = (answer: string) => (a: string, b: string) =>
  Number(b[0] === answer[0]) - Number(a[0] === answer[0]);

type KanaDistractors = (answer: string, pool: readonly string[], rng: Rng) => string[];

const KANA_DISTRACTORS: Record<Level, KanaDistractors> = {
  easy: (answer, pool, rng) =>
    shuffle(
      pool.filter((k) => lenDiff(k, answer) >= 2),
      rng,
    ),
  normal: (answer, pool, rng) =>
    pool
      .map((k) => ({ k, d: lenDiff(k, answer) + rng() * 0.5 }))
      .sort((a, b) => a.d - b.d)
      .map((x) => x.k),
  hard: (answer, pool, rng) =>
    shuffle(
      pool.filter((k) => lenDiff(k, answer) <= 1),
      rng,
    ).sort(sameHeadFirst(answer)),
};

/**
 * 読みの誤答候補。かんたんは文字数が 2 以上違う読み、ふつうは文字数が近いものから
 * （同じ近さの中はランダム）、むずかしいは文字数の差が 1 以内で、頭の文字が同じ読みを優先する。
 */
export function kanaDistractors(
  answer: string,
  pool: readonly string[],
  level: Level,
  rng: Rng,
): string[] {
  return KANA_DISTRACTORS[level](answer, pool, rng);
}
