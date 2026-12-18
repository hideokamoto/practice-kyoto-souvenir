import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_NAME, APP_URL } from '../shared/app-info';
import { modeById, rankFor } from '../quiz/game';
import { GameLauncher } from '../quiz/state/launcher';
import { QuizStore } from '../quiz/state/store';
import { SourceList } from '../shared/source-list';

@Component({
  selector: 'app-result',
  imports: [RouterLink, SourceList],
  template: `
    @if (store.finished()) {
      <section class="summary">
        <p class="mode">
          {{ label() }}{{ store.mode() === 'daily' ? '（' + store.date() + '）' : '' }}
        </p>
        <p class="score">
          {{ store.score() }} <small>/ {{ total() }}</small>
        </p>
        <p class="rank">称号：{{ rank() }}</p>
        <div class="actions">
          <a class="primary share" [href]="shareUrl()" target="_blank" rel="noopener noreferrer"
            >X でシェア</a
          >
          <button type="button" (click)="copy()">
            {{ copied() ? 'コピーしました' : '結果をコピー' }}
          </button>
          @if (store.mode() !== 'daily') {
            <button
              type="button"
              [disabled]="launcher.loading() !== null"
              (click)="launcher.start(store.mode()!)"
            >
              もう一度（同じモード）
            </button>
          }
          <a routerLink="/">モード選択へ</a>
        </div>
        @if (launcher.error(); as err) {
          <p class="error" role="alert">{{ err }}</p>
        }
      </section>

      <h2>ふりかえり</h2>
      <ol class="review">
        @for (q of store.questions(); track q.id; let i = $index) {
          <li [class.ok]="store.answers()[i] === q.answerIndex">
            <p class="q">{{ q.prompt }}</p>
            <p>
              正解：<strong>{{ q.choices[q.answerIndex] }}</strong>
              @if (store.answers()[i] !== q.answerIndex) {
                <span class="yours">（あなたの回答：{{ q.choices[store.answers()[i]!] }}）</span>
              }
            </p>
            <p class="explain">{{ q.explanation }}</p>
            <app-source-list [sources]="store.sourcesOf(q)" />
          </li>
        }
      </ol>
    }
  `,
  styleUrl: './result.css',
})
export class ResultPage implements OnInit {
  readonly store = inject(QuizStore);
  readonly launcher = inject(GameLauncher);
  readonly router = inject(Router);
  readonly copied = signal(false);

  readonly total = computed(() => this.store.questions().length);
  readonly rank = computed(() => rankFor(this.store.score(), this.total()));
  readonly label = computed(() => {
    const m = this.store.mode();
    return m ? modeById(m).label : '';
  });
  readonly shareText = computed(() => {
    const day = this.store.mode() === 'daily' ? ` ${this.store.date()}` : '';
    return `${APP_NAME}（${this.label()}${day}）で ${this.store.score()}/${this.total()} 問正解！称号「${this.rank()}」 #京都いけず問答`;
  });
  readonly shareUrl = computed(() => {
    const params = new URLSearchParams({ text: this.shareText(), url: APP_URL });
    return `https://twitter.com/intent/tweet?${params.toString()}`;
  });

  ngOnInit(): void {
    if (!this.store.finished()) void this.router.navigate(['/']);
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${this.shareText()} ${APP_URL}`);
      this.copied.set(true);
    } catch {
      // クリップボードの権限が無い環境では何もしない
    }
  }
}
