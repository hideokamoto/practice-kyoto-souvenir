import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Type } from '@angular/core';
import { provideRouter, Router, type Routes } from '@angular/router';
import { DataService } from '../data/data.service';
import type { SourceMeta } from '../data/types';
import { HomePage } from './home';
import { QuizPage } from './quiz';
import { ResultPage } from './result';
import { CreditsPage } from './credits';
import { QuizStore } from '../quiz/state/store';
import type { Media, Question } from '../quiz/question';
import { meta, photo } from '../quiz/testing/fixtures';
import { describeEach, type Case } from '../quiz/testing/cases';
import { MODES } from '../quiz/game';

const questionHead = () => ({
  id: 't:1',
  template: 't',
  prompt: '「化野」の読みは？',
  choices: ['あだしの', 'くらまぐち', 'しらかわ', 'ももやま'],
});

const questionTail = () => ({
  answerIndex: 0,
  explanation: '「化野」は「あだしの」と読みます。',
  sources: ['kyoto-navi'],
});

const question = (over: Partial<Question> = {}): Question => ({
  ...questionHead(),
  ...questionTail(),
  ...over,
});

const routes = (): Routes => [{ path: '**', children: [] }];

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes())] });
  localStorage.clear();
  return { store: TestBed.inject(QuizStore), router: TestBed.inject(Router) };
}

/** コンポーネントを作り、描画が落ち着くまで待つ */
async function rendered<T>(component: Type<T>): Promise<ComponentFixture<T>> {
  const f = TestBed.createComponent(component);
  await f.whenStable();
  return f;
}

const textsOf = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll(selector)].map((e: Element) => e.textContent?.trim());

async function showsModes(): Promise<void> {
  setup();
  const f = await rendered(HomePage);
  expect(textsOf(f.nativeElement, '.mode-name')).toEqual(MODES.map((m) => m.label));
}

/** 実データのおみやげを読んだことにし、画面遷移を記録する */
async function mockLoadAndNavigate(router: Router) {
  const omiyage = await import('../../../public/data/omiyage.json');
  vi.spyOn(TestBed.inject(DataService), 'load').mockResolvedValue({
    omiyage: omiyage.default as never,
  });
  return vi.spyOn(router, 'navigate').mockResolvedValue(true);
}

/** ホーム画面を出し、最初のモードのボタンを押す */
async function clickFirstMode(): Promise<ComponentFixture<HomePage>> {
  const f = await rendered(HomePage);
  (f.nativeElement.querySelector('button.mode') as HTMLButtonElement).click();
  return f;
}

function expectStarted(store: QuizStore): void {
  expect(store.mode()).toBe('easy');
  expect(store.questions().length).toBe(5);
}

async function startsGame(): Promise<void> {
  const { store, router } = setup();
  const nav = await mockLoadAndNavigate(router);
  await clickFirstMode();
  await vi.waitFor(() => expect(nav).toHaveBeenCalledWith(['/quiz']));
  expectStarted(store);
}

function expectAlert(f: ComponentFixture<HomePage>): void {
  f.detectChanges();
  expect(f.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
    '読み込めませんでした',
  );
}

async function showsLoadError(): Promise<void> {
  setup();
  vi.spyOn(TestBed.inject(DataService), 'load').mockRejectedValue(
    new Error('データ omiyage を読み込めませんでした'),
  );
  const f = await clickFirstMode();
  await vi.waitFor(() => expectAlert(f));
}

/** questions で通常モードを始め、出題画面を出す */
async function quizWith(questions: Question[], metas: SourceMeta[]) {
  const { store } = setup();
  store.load('normal', questions, '2026-10-25', metas);
  return rendered(QuizPage);
}

function expectQuestionShown(el: HTMLElement): NodeListOf<HTMLButtonElement> {
  expect(el.querySelector('h2')?.textContent).toContain('化野');
  const buttons = el.querySelectorAll<HTMLButtonElement>('button.choice');
  expect(buttons.length).toBe(4);
  expect(el.querySelector('.feedback')).toBeNull();
  return buttons;
}

function expectFeedback(el: HTMLElement, buttons: NodeListOf<HTMLButtonElement>): void {
  expect(el.querySelector('.verdict')?.textContent).toContain('不正解');
  expect(el.querySelector('.feedback')?.textContent).toContain('あだしの');
  expect(el.querySelector('.sources')?.textContent).toContain('kyoto-navi');
  expect(buttons[0].classList).toContain('correct');
}

const clickAt = (buttons: NodeListOf<HTMLButtonElement>, i: number) => buttons[i].click();

async function answersAndExplains(): Promise<void> {
  const f = await quizWith([question()], [meta('kyoto-navi')]);
  const buttons = expectQuestionShown(f.nativeElement);
  clickAt(buttons, 1);
  await f.whenStable();
  expectFeedback(f.nativeElement, buttons);
}

const AERIAL: Media = { kind: 'aerial', lat: 34.9949, lon: 135.785, zoom: 17, alt: '航空写真' };

function expectAerial(el: HTMLElement): void {
  const imgs = [...el.querySelectorAll('.aerial img')] as HTMLImageElement[];
  expect(imgs.length).toBe(9);
  expect(imgs[0].src).toMatch(/^https:\/\/cyberjapandata\.gsi\.go\.jp\/xyz\/seamlessphoto\/17\//);
  expect(el.querySelector('.aerial .marker')).not.toBeNull();
  expect(el.querySelector('.aerial')?.textContent).toContain('国土地理院');
}

async function showsAerial(): Promise<void> {
  const f = await quizWith([question({ media: AERIAL })], []);
  expectAerial(f.nativeElement);
}

const photoQuestion = () =>
  question({ media: { kind: 'photo', photo: photo('X'), alt: '寺の写真' } });

function expectCredit(fig: HTMLElement): void {
  expect(fig.querySelector('img')?.getAttribute('alt')).toBe('寺の写真');
  expect(fig.textContent).toContain('撮影者');
  expect(fig.textContent).toContain('CC BY-SA 4.0');
}

async function showsCredit(): Promise<void> {
  const f = await quizWith([photoQuestion()], []);
  expectCredit(f.nativeElement.querySelector('figure.photo'));
}

function expectPhotoStatus(el: HTMLElement): void {
  expect(el.querySelector('figure.photo [role="status"]')?.textContent).toContain(
    '読み込めませんでした',
  );
}

async function showsPhotoError(): Promise<void> {
  const f = await quizWith([photoQuestion()], []);
  f.nativeElement.querySelector('figure.photo img').dispatchEvent(new Event('error'));
  await f.whenStable();
  expectPhotoStatus(f.nativeElement);
}

/** 2 問を始め、1 問目は正解・2 問目は不正解で答える */
function playTwo(store: QuizStore): void {
  store.load('normal', [question(), question({ id: 't:2' })], '2026-10-25', []);
  store.answer(0);
  store.next();
  store.answer(1);
}

function expectResult(el: HTMLElement): void {
  expect(el.querySelector('.score')?.textContent).toContain('1');
  expect(el.querySelector('.rank')?.textContent?.length).toBeGreaterThan(3);
  const share = el.querySelector<HTMLAnchorElement>('a.share')!;
  expect(decodeURIComponent(share.href)).toContain('京都いけず問答');
  expect(el.querySelectorAll('.review li').length).toBe(2);
}

async function showsResult(): Promise<void> {
  const { store } = setup();
  playTwo(store);
  const f = await rendered(ResultPage);
  expectResult(f.nativeElement);
}

const creditData = () => ({
  omiyage: { meta: [meta('kyoto-navi')], items: [] },
  kakei: { meta: [meta('kakei')], period: '', items: [] },
});

async function expectCredits(f: ComponentFixture<CreditsPage>): Promise<void> {
  await f.whenStable();
  const text = f.nativeElement.textContent as string;
  expect(text).toContain('kyoto-navi');
  expect(text).toContain('kakei');
  expect(text).toContain('国土地理院');
}

async function showsAllSources(): Promise<void> {
  setup();
  vi.spyOn(TestBed.inject(DataService), 'load').mockResolvedValue(creditData());
  const f = TestBed.createComponent(CreditsPage);
  await vi.waitFor(() => expectCredits(f));
}

const HOME: Case[] = [
  ['難易度 3 つと今日の 5 問を表示する', showsModes],
  ['モードを選ぶとデータを読み、5 問を作って出題画面へ移る', startsGame],
  ['読み込みに失敗したら、その旨を表示する', showsLoadError],
];

const QUIZ: Case[] = [
  ['問題と選択肢を出し、回答すると正誤・解説・出典を出す', answersAndExplains],
  ['航空写真の問題では、地理院タイルと中心の印を出す', showsAerial],
  ['写真の問題では、作者とライセンスを写真の下に出す', showsCredit],
];

describeEach([
  ['HomePage', HOME],
  ['QuizPage', QUIZ],
  ['写真が読み込めないとき', [['写真の枠に読み込めなかったことを出す', showsPhotoError]]],
  ['ResultPage', [['得点・称号・シェア用リンクを出す', showsResult]]],
  ['CreditsPage', [['全データの出典と、地理院タイルの出典を出す', showsAllSources]]],
]);
