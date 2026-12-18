import { TestBed } from '@angular/core/testing';
import { QuizStore } from './store';
import type { Question } from '../question';

const head = (id: string) => ({ id, template: 't', prompt: 'p', choices: ['a', 'b', 'c', 'd'] });
const tail = () => ({ explanation: 'e', sources: ['s'] });

const q = (id: string, answerIndex = 0): Question => ({ ...head(id), answerIndex, ...tail() });

let store: QuizStore;

function freshStore(): void {
  localStorage.clear();
  store = TestBed.inject(QuizStore);
}

function startsAtFirst(): void {
  store.load('normal', [q('1'), q('2')], '2026-10-25');
  expect(store.mode()).toBe('normal');
  expect(store.index()).toBe(0);
  expect(store.current()?.id).toBe('1');
  expectUnanswered();
}

function expectUnanswered(): void {
  expect(store.currentAnswer()).toBeNull();
  expect(store.finished()).toBe(false);
}

function answersOnce(): void {
  store.load('normal', [q('1', 2)], '2026-10-25');
  store.answer(1);
  store.answer(2);
  expect(store.currentAnswer()).toBe(1);
  expect(store.score()).toBe(0);
}

function nextIsFalseAtEnd(): void {
  store.load('normal', [q('1'), q('2')], '2026-10-25');
  store.answer(0);
  expect(store.next()).toBe(true);
  store.answer(0);
  expectFinishedWith(2);
}

function expectFinishedWith(score: number): void {
  expect(store.next()).toBe(false);
  expect(store.finished()).toBe(true);
  expect(store.score()).toBe(score);
}

/** hard を 1 問で始め、choice と答える */
function playHard(choice: number): void {
  store.load('hard', [q('1')], '2026-10-25');
  store.answer(choice);
}

function keepsBest(): void {
  playHard(0);
  expect(store.best('hard')).toBe(1);
  playHard(3);
  expect(store.best('hard')).toBe(1);
  expect(store.best('normal')).toBeNull();
}

function recordsDaily(): void {
  store.load('daily', [q('1'), q('2')], '2026-10-25');
  store.answer(0);
  store.next();
  store.answer(1);
  expectDailyResult();
}

function expectDailyResult(): void {
  expect(store.dailyResult('2026-10-25')).toBe(1);
  expect(store.dailyResult('2026-10-26')).toBeNull();
}

const deny = () => {
  throw new Error('denied');
};

function worksWithoutStorage(): void {
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(deny);
  store.load('hard', [q('1')], '2026-10-25');
  expect(() => store.answer(0)).not.toThrow();
  spy.mockRestore();
}

const CASES: [string, () => void][] = [
  ['開始すると 1 問目から、未回答の状態になる', startsAtFirst],
  ['回答は 1 問につき 1 回だけ受け付ける', answersOnce],
  ['next は最後の問題で false を返す', nextIsFalseAtEnd],
  ['全問答えたら自己ベストを保存し、低い点では上書きしない', keepsBest],
  ['今日の5問は日付ごとの結果を残す', recordsDaily],
  ['localStorage が使えなくても動く', worksWithoutStorage],
];

describe('QuizStore', () => {
  beforeEach(freshStore);
  for (const [name, fn] of CASES) it(name, fn);
});
