import { makeQuestion, type QuestionSpec } from './make';
import { mulberry32 } from './rng';

const base = {
  template: 't',
  key: 'k',
  prompt: '問題',
  explanation: '解説',
  sources: ['s'],
};

type AnswerKeys = 'answer' | 'distractors';

/** base に answer・distractors などを足して、シード 1 で問題を作る */
const make = (spec: Partial<QuestionSpec> & Pick<QuestionSpec, AnswerKeys>) =>
  makeQuestion({ ...base, ...spec }, mulberry32(1));

function mixesChoices(): void {
  const q = make({ answer: 'A', distractors: ['B', 'C', 'D'] })!;
  expect(q.id).toBe('t:k');
  expect(q.choices.length).toBe(4);
  expect(q.choices[q.answerIndex]).toBe('A');
  expect([...q.choices].sort()).toEqual(['A', 'B', 'C', 'D']);
}

function nullWhenTooFew(): void {
  expect(make({ answer: 'A', distractors: ['B', 'C'] })).toBeNull();
}

function twoChoices(): void {
  const q = make({ answer: 'A', distractors: ['B'], minChoices: 2 })!;
  expect(q.choices.length).toBe(2);
}

function dropsVariants(): void {
  const q = make({ answer: '八ツ橋', distractors: ['八ッ橋', 'B', 'B', 'C', 'D'] })!;
  expect([...q.choices].sort()).toEqual(['B', 'C', 'D', '八ツ橋']);
}

function atMostThree(): void {
  const q = make({ answer: 'A', distractors: ['B', 'C', 'D', 'E'] })!;
  expect(q.choices.length).toBe(4);
}

function nullWhenLeaked(): void {
  expect(make({ prompt: '八ッ橋は？', answer: '八ツ橋', distractors: ['B', 'C', 'D'] })).toBeNull();
  expect(
    make({ quote: 'これは 八ツ橋', answer: '八ツ橋', distractors: ['B', 'C', 'D'] }),
  ).toBeNull();
}

const CASES: [string, () => void][] = [
  ['正解と誤答を混ぜ、answerIndex が正解を指す', mixesChoices],
  ['誤答が足りなければ null', nullWhenTooFew],
  ['minChoices を下げれば 2 択も作れる', twoChoices],
  ['表記ゆれで正解と同じになる誤答・重複する誤答は除く', dropsVariants],
  ['誤答は最大 3 つまで使う', atMostThree],
  ['問題文・引用に正解が含まれていれば null', nullWhenLeaked],
];

describe('makeQuestion', () => {
  for (const [name, fn] of CASES) it(name, fn);
});
