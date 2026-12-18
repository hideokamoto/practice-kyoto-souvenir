import { Component, computed, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { modeById } from '../quiz/game';
import { QuizStore } from '../quiz/state/store';
import { AerialPhoto } from '../shared/aerial-photo';
import { CommonsPhoto } from '../shared/commons-photo';
import { SourceList } from '../shared/source-list';

@Component({
  selector: 'app-quiz',
  imports: [AerialPhoto, CommonsPhoto, SourceList],
  template: `
    @if (store.current(); as q) {
      <p class="progress">
        {{ modeLabel() }} ・ {{ store.index() + 1 }} / {{ store.questions().length }}
      </p>
      <h2>{{ q.prompt }}</h2>
      @if (q.quote) {
        <blockquote>{{ q.quote }}</blockquote>
      }
      @switch (q.media?.kind) {
        @case ('aerial') {
          @if (q.media; as m) {
            @if (m.kind === 'aerial') {
              <app-aerial-photo [lat]="m.lat" [lon]="m.lon" [zoom]="m.zoom" [alt]="m.alt" />
            }
          }
        }
        @case ('photo') {
          @if (q.media; as m) {
            @if (m.kind === 'photo') {
              <app-commons-photo [photo]="m.photo" [alt]="m.alt" />
            }
          }
        }
      }

      <div class="choices" role="group" aria-label="選択肢">
        @for (c of q.choices; track $index; let i = $index) {
          <button
            type="button"
            class="choice"
            [class.correct]="answered() && i === q.answerIndex"
            [class.wrong]="answered() && i === store.currentAnswer() && i !== q.answerIndex"
            [disabled]="answered()"
            (click)="store.answer(i)"
          >
            <span class="letter">{{ letters[i] }}</span>
            <span>{{ c }}</span>
          </button>
        }
      </div>

      @if (answered()) {
        <section class="feedback" aria-live="polite">
          <p class="verdict" [class.ok]="isCorrect()">
            {{ isCorrect() ? '正解！' : '不正解… 正解は「' + q.choices[q.answerIndex] + '」' }}
          </p>
          <p class="explanation">{{ q.explanation }}</p>
          <app-source-list [sources]="store.sourcesOf(q)" />
          <button type="button" class="primary" (click)="next()">
            {{ isLast() ? '結果を見る' : '次の問題へ' }}
          </button>
        </section>
      }
    }
  `,
  styleUrl: './quiz.css',
})
export class QuizPage implements OnInit {
  readonly store = inject(QuizStore);
  readonly router = inject(Router);
  readonly letters = ['A', 'B', 'C', 'D'];
  readonly modeLabel = computed(() => {
    const m = this.store.mode();
    return m ? modeById(m).label : '';
  });

  ngOnInit(): void {
    if (!this.store.current()) void this.router.navigate(['/']);
  }

  answered(): boolean {
    return this.store.currentAnswer() !== null;
  }

  isCorrect(): boolean {
    return this.store.currentAnswer() === this.store.current()?.answerIndex;
  }

  isLast(): boolean {
    return this.store.index() === this.store.questions().length - 1;
  }

  next(): void {
    return this.store.next() ? this.scrollToTop() : this.goToResult();
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0 });
  }

  goToResult(): void {
    void this.router.navigate(['/result']);
  }
}
