import type { Media, Question } from '../question';
import { shuffle, type Rng } from './rng';
import { containsLoosely, normalize } from './text';

export interface QuestionSpec {
  template: string;
  key: string;
  prompt: string;
  quote?: string;
  media?: Media;
  answer: string;
  /** 候補を多めに渡してよい。正解と同じもの・重複を除いた先頭から最大 3 つ使う。 */
  distractors: readonly string[];
  /** 選択肢の最少数（既定 4）。これに届かなければ問題を作らない。 */
  minChoices?: number;
  explanation: string;
  sources: string[];
}

/** keys[i] が空でなく、正解とも、それより前の候補とも違うか。 */
function isFreshKey(keys: readonly string[], i: number, answerKey: string): boolean {
  return keys[i] !== '' && keys[i] !== answerKey && keys.indexOf(keys[i]) === i;
}

/** 誤答の候補から、正解と表記ゆれで同じもの・重複を除いて先頭から 3 つ。 */
function distinctDistractors(spec: QuestionSpec): string[] {
  const keys = spec.distractors.map(normalize);
  const answerKey = normalize(spec.answer);
  return spec.distractors.filter((_, i) => isFreshKey(keys, i, answerKey)).slice(0, 3);
}

function hasEnoughChoices(spec: QuestionSpec, wrong: readonly string[]): boolean {
  return wrong.length + 1 >= (spec.minChoices ?? 4);
}

/** 問題文・引用・画像の代替テキストに正解が含まれているか。 */
function leaksAnswer(spec: QuestionSpec): boolean {
  const visible = [spec.prompt, spec.quote ?? '', spec.media?.alt ?? ''].join('\n');
  return containsLoosely(visible, spec.answer);
}

function isBuildable(spec: QuestionSpec, wrong: readonly string[]): boolean {
  return hasEnoughChoices(spec, wrong) && !leaksAnswer(spec);
}

function headOf(spec: QuestionSpec) {
  return { id: `${spec.template}:${spec.key}`, template: spec.template, prompt: spec.prompt };
}

function extrasOf(spec: QuestionSpec) {
  return {
    ...(spec.quote !== undefined ? { quote: spec.quote } : {}),
    ...(spec.media ? { media: spec.media } : {}),
  };
}

function choicesOf(spec: QuestionSpec, choices: string[]) {
  return { choices, answerIndex: choices.indexOf(spec.answer) };
}

function tailOf(spec: QuestionSpec) {
  return { explanation: spec.explanation, sources: spec.sources };
}

function withChoices(spec: QuestionSpec, choices: string[]): Question {
  return { ...headOf(spec), ...extrasOf(spec), ...choicesOf(spec, choices), ...tailOf(spec) };
}

const answerOf = (spec: QuestionSpec) => spec.answer;

function assemble(spec: QuestionSpec, wrong: readonly string[], rng: Rng): Question {
  return withChoices(spec, shuffle([answerOf(spec), ...wrong], rng));
}

/**
 * 選択肢を組み立てて Question にする。次のときは null を返し、呼び出し側が別の対象で作り直す。
 * - 誤答が足りない（正解と表記ゆれで同じもの・重複は数えない）
 * - 問題文・引用・画像の代替テキストに正解が含まれている
 */
export function makeQuestion(spec: QuestionSpec, rng: Rng): Question | null {
  const wrong = distinctDistractors(spec);
  return isBuildable(spec, wrong) ? assemble(spec, wrong, rng) : null;
}
