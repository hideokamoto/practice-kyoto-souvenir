import { inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService } from '../../data/data.service';
import { GSI_META } from '../../data/static-sources';
import type { SourceMeta } from '../../data/types';
import { jstDate, modeById, startGame, type ModeId } from '../game';
import type { Datasets, Question } from '../question';
import { fail } from '../lib/fail';
import { mulberry32 } from '../lib/rng';
import { QuizStore } from './store';

function errorMessage(e: unknown): string {
  return e instanceof Error ? messageOf(e) : String(e);
}

function messageOf(e: Error): string {
  return e.message;
}

function nonEmpty(questions: Question[]): Question[] {
  return questions.length > 0 ? questions : fail('問題を作れませんでした');
}

/** 読み込んだデータの出典に、地理院タイルの出典を加える。 */
function sourcesOf(d: Datasets): SourceMeta[] {
  return [...(Object.values(d) as { meta: SourceMeta[] }[]).flatMap((x) => x.meta), GSI_META];
}

/** モードを始める（データを読み、問題を作り、出題画面へ移る）。ホームと結果画面から使う。 */
@Service()
export class GameLauncher {
  private readonly data = inject(DataService);
  private readonly store = inject(QuizStore);
  private readonly router = inject(Router);

  readonly loading = signal<ModeId | null>(null);
  readonly error = signal<string | null>(null);

  async start(mode: ModeId): Promise<void> {
    this.loading.set(mode);
    this.error.set(null);
    await this.launchOrReport(mode);
    this.loading.set(null);
  }

  /** 失敗したら例外にせず、error に理由を入れる。 */
  private async launchOrReport(mode: ModeId): Promise<void> {
    try {
      await this.launch(mode);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async launch(mode: ModeId): Promise<void> {
    const d = await this.data.load(modeById(mode).needs);
    const now = new Date();
    this.store.load(mode, questionsFor(mode, d, now), jstDate(now), sourcesOf(d));
    await this.router.navigate(['/quiz']);
  }
}

function questionsFor(mode: ModeId, d: Datasets, now: Date): Question[] {
  return nonEmpty(startGame(mode, d, now, mulberry32(Math.floor(Math.random() * 2 ** 32))));
}
