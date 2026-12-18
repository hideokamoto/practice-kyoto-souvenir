import { buildDaily, buildGame, jstDate, MODES, QUESTIONS_PER_GAME, rankFor } from './game';
import type { ModeDef } from './game';
import type { Datasets, Question, Template } from './question';
import { mulberry32 } from './lib/rng';
import { makeQuestion } from './lib/make';
import { describeEach, type Case } from './testing/cases';

// 出題対象が数字だけの簡単なテンプレートで、組み立ての規則だけを確かめる。
const fakeRest = () => ({ distractors: ['x', 'y', 'z'], explanation: 'e', sources: ['s'] });

const fakeSpec = (id: string, i: number) => ({
  template: id,
  key: String(i),
  prompt: `${id} ${i}`,
  answer: `正解${i}`,
  ...fakeRest(),
});

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const fake = (id: string, n: number, needs: Template['needs'] = 'omiyage'): Template<number> => ({
  id,
  needs,
  candidates: () => range(n),
  key: (i) => String(i),
  build: (i, _d, rng) => makeQuestion(fakeSpec(id, i), rng),
});

const idsOf = (qs: Question[]) => qs.map((q) => q.id);

function fiveUnique(): void {
  const ids = idsOf(buildGame([fake('t1', 20), fake('t2', 20)], {}, mulberry32(1)));
  expect(ids.length).toBe(QUESTIONS_PER_GAME);
  expect(new Set([...ids]).size).toBe(QUESTIONS_PER_GAME);
}

function rotatesTemplates(): void {
  const ts = ['a', 'b', 'c', 'd', 'e'].map((id) => fake(id, 10));
  const qs = buildGame(ts, {}, mulberry32(7));
  expect(new Set(qs.map((q) => q.template)).size).toBe(5);
}

function oncePerEntity(): void {
  const qs = buildGame([fake('t1', 3), fake('t2', 3)], {}, mulberry32(3));
  const keys = qs.map((q) => q.id.split(':')[1]);
  expect(new Set([...keys]).size).toBe(keys.length);
  expect(qs.length).toBe(3);
}

function skipsBroken(): void {
  const broken: Template<number> = { ...fake('broken', 50), build: () => null };
  const qs = buildGame([broken, fake('ok', 10)], {}, mulberry32(2));
  expect(qs.length).toBe(5);
  expect(qs.every((q) => q.template === 'ok')).toBe(true);
}

function candidatesOnce(): void {
  const t = fake('t1', 20);
  const spy = vi.spyOn(t, 'candidates');
  buildGame([t], {}, mulberry32(1));
  expect(spy).toHaveBeenCalledTimes(1);
}

const spyLevels = (t: Template<number>) => ({
  cands: vi.spyOn(t, 'candidates'),
  build: vi.spyOn(t, 'build'),
});
type LevelSpies = ReturnType<typeof spyLevels>;

/** 「むずかしい」で組み立てると、選び出しにも問題づくりにも hard が渡る */
function expectHardRun(
  t: Template<number>,
  cands: LevelSpies['cands'],
  build: LevelSpies['build'],
) {
  buildGame([t], {}, mulberry32(1), 'hard');
  expect(cands).toHaveBeenCalledWith({}, 'hard');
  expect(build.mock.calls.every((c) => c[3] === 'hard')).toBe(true);
}

function passesLevel(): void {
  const t = fake('t1', 20);
  const { cands, build } = spyLevels(t);
  expectHardRun(t, cands, build);
  buildGame([t], {}, mulberry32(1));
  expect(cands).toHaveBeenLastCalledWith({}, 'normal');
}

function sameSeedSameGame(): void {
  const ts = [fake('t1', 30), fake('t2', 30)];
  expect(buildGame(ts, {}, mulberry32(9))).toEqual(buildGame(ts, {}, mulberry32(9)));
}

const MODE_LEVELS = [
  ['easy', 'easy'],
  ['normal', 'normal'],
  ['hard', 'hard'],
  ['daily', 'normal'],
];

function expectModeShape(m: ModeDef): void {
  const ids = m.templates.map((t) => t.id);
  expect(new Set([...ids]).size).toBe(ids.length);
  expect(m.label.length).toBeGreaterThan(0);
  expect(m.description.length).toBeGreaterThan(0);
  for (const t of m.templates) expect(m.needs).toContain(t.needs);
}

function modesAndLevels(): void {
  expect(MODES.map((m) => [m.id, m.level])).toEqual(MODE_LEVELS);
  for (const m of MODES) expectModeShape(m);
}

function jstDay(): void {
  expect(jstDate(new Date('2026-10-25T14:59:59Z'))).toBe('2026-10-25');
  expect(jstDate(new Date('2026-10-25T15:00:00Z'))).toBe('2026-10-26');
}

const ds: Datasets = {};
const DAILY_NEEDS = ['omiyage', 'meisho', 'kakei', 'kanko', 'shaji', 'sangyo'] as const;
const dailyTemplates = DAILY_NEEDS.map((m) => fake(`${m}.t`, 20, m));

function sameDateSameDaily(): void {
  const a = buildDaily('2026-10-25', dailyTemplates, ds);
  const { length } = a;
  expect(length).toBe(5);
  expect(buildDaily('2026-10-25', dailyTemplates, ds)).toEqual(a);
  expect(buildDaily('2026-10-26', dailyTemplates, ds)).not.toEqual(a);
}

function dailyFromAllDatasets(): void {
  const qs = buildDaily('2026-10-25', dailyTemplates, ds);
  expect(new Set(qs.map((q) => q.template)).size).toBe(5);
}

function titlesByScore(): void {
  const titles = [0, 1, 2, 3, 4, 5].map((s) => rankFor(s, 5));
  expect(new Set([...titles]).size).toBe(6);
  expect(rankFor(5, 5)).toBe(titles[5]);
  expect(rankFor(0, 0)).toBe(titles[0]);
}

const BUILD_GAME: Case[] = [
  ['5 問、id が重複しない', fiveUnique],
  ['テンプレートを順番に回す（5 種類あれば全部 1 回ずつ）', rotatesTemplates],
  ['同じデータセットの同じ対象は、テンプレートが違っても 1 プレイで 1 回だけ', oncePerEntity],
  ['作れない対象は飛ばして、作れるものだけで埋める', skipsBroken],
  ['1 プレイの組み立てで、各テンプレートの出題対象は 1 回だけ求める', candidatesOnce],
  ['難易度を、出題対象の選び出しと問題づくりの両方に渡す（省略したら「ふつう」）', passesLevel],
  ['同じシードなら同じ出題', sameSeedSameGame],
];

describeEach([
  ['buildGame', BUILD_GAME],
  ['MODES', [['難易度 3 段階と今日の 5 問。難易度のモードはその難易度で出題する', modesAndLevels]]],
  ['jstDate', [['日本時間の日付を返す', jstDay]]],
  [
    'buildDaily',
    [
      ['日付が同じなら同じ 5 問、違えば違う 5 問', sameDateSameDaily],
      ['5 問はすべて違うデータセットから出す', dailyFromAllDatasets],
    ],
  ],
  ['rankFor', [['正答数に応じた称号を返す', titlesByScore]]],
]);
