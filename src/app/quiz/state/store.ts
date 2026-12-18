import { computed, Service, signal } from '@angular/core';
import type { SourceMeta } from '../../data/types';
import type { ModeId } from '../game';
import type { Question } from '../question';

const KEY = 'kyoto-ikezu-quiz';
const bestKey = (mode: ModeId) => `${KEY}:best:${mode}`;
const dailyKey = (date: string) => `${KEY}:daily:${date}`;

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function finiteOrNull(n: number): number | null {
  return Number.isFinite(n) ? n : null;
}

function read(key: string): number | null {
  return finiteOrNull(Number(readRaw(key) ?? NaN));
}

function write(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // プライベートモードなどで保存できなくても、遊ぶのには困らない
  }
}

function unanswered(questions: Question[]): null[] {
  return questions.map(() => null);
}

/** 自己ベストを更新する得点か（まだ記録が無ければ更新）。 */
function beats(score: number, prev: number | null): boolean {
  return prev === null || score > prev;
}

@Service()
export class QuizStore {
  readonly mode = signal<ModeId | null>(null);
  readonly date = signal<string>('');
  readonly questions = signal<Question[]>([]);
  readonly answers = signal<(number | null)[]>([]);
  readonly index = signal(0);
  /** 出題に使ったデータの出典。解説の下に出す。 */
  readonly sources = signal<SourceMeta[]>([]);

  readonly current = computed(() => this.questions()[this.index()] ?? null);
  readonly currentAnswer = computed(() => this.answers()[this.index()] ?? null);
  readonly score = computed(
    () => this.questions().filter((q, i) => this.answers()[i] === q.answerIndex).length,
  );
  readonly finished = computed(
    () => this.questions().length > 0 && this.answers().every((a) => a !== null),
  );

  load(mode: ModeId, questions: Question[], date: string, sources: SourceMeta[] = []): void {
    this.mode.set(mode);
    this.sources.set(sources);
    this.date.set(date);
    this.loadQuestions(questions);
  }

  answer(choice: number): void {
    if (this.currentAnswer() === null) this.record(choice);
  }

  next(): boolean {
    return this.hasNext() && this.advance();
  }

  sourcesOf(q: Question): SourceMeta[] {
    return q.sources.map((id) => this.sources().find((m) => m.id === id)).filter((m) => !!m);
  }

  best(mode: ModeId): number | null {
    return read(bestKey(mode));
  }

  dailyResult(date: string): number | null {
    return read(dailyKey(date));
  }

  private loadQuestions(questions: Question[]): void {
    this.questions.set(questions);
    this.answers.set(unanswered(questions));
    this.index.set(0);
  }

  private record(choice: number): void {
    const i = this.index();
    this.answers.update((xs) => xs.map((a, k) => (k === i ? choice : a)));
    this.saveIfFinished();
  }

  private saveIfFinished(): void {
    if (this.finished()) this.save(this.mode());
  }

  private hasNext(): boolean {
    return this.index() < this.questions().length - 1;
  }

  private advance(): true {
    this.index.update((i) => i + 1);
    return true;
  }

  private save(mode: ModeId | null): void {
    if (mode) this.saveFor(mode);
  }

  private saveFor(mode: ModeId): void {
    this.saveBest(mode);
    this.saveDaily(mode);
  }

  private saveBest(mode: ModeId): void {
    if (beats(this.score(), read(bestKey(mode)))) write(bestKey(mode), this.score());
  }

  /** 今日の5問は、その日の最初の結果だけを残す。 */
  private saveDaily(mode: ModeId): void {
    if (mode === 'daily' && read(dailyKey(this.date())) === null) this.saveDailyScore();
  }

  private saveDailyScore(): void {
    write(dailyKey(this.date()), this.score());
  }
}
