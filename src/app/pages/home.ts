import { Component, inject } from '@angular/core';
import { APP_NAME, APP_TAGLINE } from '../shared/app-info';
import { jstDate, MODES, QUESTIONS_PER_GAME, type ModeDef, type ModeId } from '../quiz/game';
import { GameLauncher } from '../quiz/state/launcher';
import { QuizStore } from '../quiz/state/store';

@Component({
  selector: 'app-home',
  template: `
    <section class="hero">
      <p class="eyebrow">{{ tagline }}</p>
      <h1>{{ name }}</h1>
      <p class="lead">
        京都市・京都府・国のオープンデータから、毎回ちがう問題を自動で作ります。1 回
        {{ perGame }} 問。
      </p>
    </section>

    @if (launcher.error(); as err) {
      <p class="error" role="alert">{{ err }}。時間をおいて、もう一度お試しください。</p>
    }

    <section class="modes">
      @for (m of modes; track m.id) {
        <button
          type="button"
          class="mode"
          [class.daily]="m.id === 'daily'"
          [disabled]="launcher.loading() !== null"
          [attr.aria-busy]="launcher.loading() === m.id"
          (click)="launcher.start(m.id)"
        >
          <span class="mode-name">{{ m.label }}</span>
          <span class="mode-desc">{{ m.description }}</span>
          @if (launcher.loading() === m.id) {
            <span class="status">読み込み中…</span>
          } @else if (status(m); as s) {
            <span class="status">{{ s }}</span>
          }
        </button>
      }
    </section>
  `,
  styleUrl: './home.css',
})
export class HomePage {
  readonly launcher = inject(GameLauncher);
  readonly store = inject(QuizStore);
  readonly modes = MODES;
  readonly name = APP_NAME;
  readonly tagline = APP_TAGLINE;
  readonly perGame = QUESTIONS_PER_GAME;

  status(m: ModeDef): string | null {
    return m.id === 'daily' ? this.dailyStatus() : this.bestStatus(m.id);
  }

  dailyStatus(): string | null {
    const r = this.store.dailyResult(jstDate(new Date()));
    return r === null ? null : `今日は ${r} / ${this.perGame} 問正解`;
  }

  bestStatus(mode: ModeId): string | null {
    const b = this.store.best(mode);
    return b === null ? null : `自己ベスト ${b} / ${this.perGame}`;
  }
}
