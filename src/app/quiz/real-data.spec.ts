// 生成済みの public/data/*.json 全体に対する性質テスト。
// データを作り直したら、このテストで「どの問題も壊れていない」ことを確かめる。
import omiyageJson from '../../../public/data/omiyage.json';
import meishoJson from '../../../public/data/meisho.json';
import kakeiJson from '../../../public/data/kakei.json';
import kankoJson from '../../../public/data/kanko.json';
import shajiJson from '../../../public/data/shaji.json';
import sangyoJson from '../../../public/data/sangyo.json';
import type {
  KakeiData,
  Photo,
  KankoData,
  MeishoData,
  OmiyageData,
  SangyoData,
  ShajiData,
  SourceMeta,
} from '../data/types';
import { buildDaily, buildGame, MODES, QUESTIONS_PER_GAME, type ModeDef } from './game';
import { LEVELS, type Datasets, type Level, type Question } from './question';
import { mulberry32, type Rng } from './lib/rng';
import { expectWellFormed } from './testing/invariants';
import { describeEach, type Case } from './testing/cases';
import type { AnyTemplate } from './templates/shared/common';
import { GSI_META } from '../data/static-sources';

const d: Datasets = {
  omiyage: omiyageJson as unknown as OmiyageData,
  meisho: meishoJson as unknown as MeishoData,
  kakei: kakeiJson as unknown as KakeiData,
  kanko: kankoJson as unknown as KankoData,
  shaji: shajiJson as unknown as ShajiData,
  sangyo: sangyoJson as unknown as SangyoData,
};
const allMeta: SourceMeta[] = [
  ...(Object.values(d) as { meta: SourceMeta[] }[]).flatMap((x) => x.meta),
  GSI_META,
];
const sourceIds = allMeta.map((m) => m.id);
const daily = MODES.find((m) => m.id === 'daily')!;

/** 1 テンプレート・1 難易度あたりに作ってみる問題の数 */
const N = 150;

type Build = (e: unknown, rng: Rng) => Question | null;

/** 正しい形を確かめて 1、作れなければ 0 */
function wellFormed(q: Question): number {
  expectWellFormed(q, sourceIds);
  return 1;
}

const checked = (q: Question | null): number => (q ? wellFormed(q) : 0);

/** rng で対象を 1 つ選び、問題を作って確かめる */
function tryBuild(cands: readonly unknown[], build: Build, rng: Rng): number {
  const e = cands[Math.floor(rng() * cands.length)];
  return checked(build(e, rng));
}

/** シード 0〜N-1 で作り、作れた問題の数を返す */
function countWellFormed(cands: readonly unknown[], build: Build): number {
  let ok = 0;
  for (let seed = 0; seed < N; seed++) ok += tryBuild(cands, build, mulberry32(seed));
  return ok;
}

function expectEnough({ length }: readonly unknown[], label: string): void {
  expect(length, `${label} の対象数`).toBeGreaterThanOrEqual(8);
}

function checkTemplate(t: AnyTemplate, level: Level): void {
  const cands = t.candidates(d, level);
  expectEnough(cands, `${t.id}/${level}`);
  const ok = countWellFormed(cands, (e, rng) => t.build(e, d, rng, level));
  // 作れない対象があってもよいが、半分以上は作れること
  expect(ok / N, `${t.id}/${level} の作成成功率`).toBeGreaterThanOrEqual(0.5);
}

const templateName = ({ id }: AnyTemplate, level: Level) =>
  `${id}（${level}）: 対象が十分にあり、作った問題がすべて正しい形`;

const templateCase =
  (level: Level) =>
  (t: AnyTemplate): Case => [templateName(t, level), () => checkTemplate(t, level)];

const TEMPLATE_CASES = LEVELS.flatMap((level) => daily.templates.map(templateCase(level)));

function expectFullGame(qs: Question[]): void {
  expect(qs.length).toBe(QUESTIONS_PER_GAME);
  expect(new Set(qs.map((q) => q.id)).size).toBe(QUESTIONS_PER_GAME);
}

function fullGames(m: ModeDef): void {
  for (let seed = 0; seed < 60; seed++)
    expectFullGame(buildGame(m.templates, d, mulberry32(seed), m.level));
}

/** シード start〜start+9 の 10 回で出た問題の id（出た順） */
const gameIds = (m: ModeDef, start: number) =>
  Array.from({ length: 10 }, (_, k) => start + k).flatMap((seed) =>
    buildGame(m.templates, d, mulberry32(seed), m.level).map((q) => q.id),
  );

/** 10 回のうち、それまでに出た問題がまた出た回数 */
function repeatsIn(m: ModeDef, start: number): number {
  const ids = gameIds(m, start);
  return ids.length - new Set([...ids]).size;
}

function fewRepeats(m: ModeDef): void {
  let worst = 0;
  for (let start = 0; start < 200; start += 10) worst = Math.max(worst, repeatsIn(m, start));
  expect(worst).toBeLessThanOrEqual(5);
}

function modeCases(m: ModeDef): Case[] {
  const { label } = m;
  return [
    [`${label}: どのシードでも 5 問そろい、id が重複しない`, () => fullGames(m)],
    [`${label}: 続けて 10 回遊んでも、同じ問題は 50 問中 5 問以下`, () => fewRepeats(m)],
  ];
}

const DAILY_START = Date.UTC(2026, 9, 1);
const dateAt = (i: number) => new Date(DAILY_START + i * 86400000).toISOString().slice(0, 10);

function sixtyDays(): void {
  for (let i = 0; i < 60; i++)
    expect(buildDaily(dateAt(i), daily.templates, d).length).toBe(QUESTIONS_PER_GAME);
}

const MODE_CASES: Case[] = [
  ...MODES.filter((x) => x.id !== 'daily').flatMap(modeCases),
  ['今日の5問: 60 日分すべて 5 問そろう', sixtyDays],
];

function expectCommonsHost(photo: Photo | null): void {
  if (photo) expect(new URL(photo.thumb).host).toBe('upload.wikimedia.org');
}

function photosFromCommons(): void {
  for (const s of d.shaji!.items) expectCommonsHost(s.photo);
}

function expectMeta(m: SourceMeta): void {
  expect(m.url).toMatch(/^https:\/\//);
  expect(m.license.length).toBeGreaterThan(0);
  expect(m.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
}

function metasComplete(): void {
  for (const m of allMeta) expectMeta(m);
}

const DELIVERY_CASES: Case[] = [
  [
    '写真は upload.wikimedia.org だけから読む（games.hidetaka.dev の CSP に合わせる）',
    photosFromCommons,
  ],
  ['すべての出典に URL・ライセンス・取得日がある', metasComplete],
];

describeEach([
  ['実データ: テンプレートごと・難易度ごと', TEMPLATE_CASES],
  ['実データ: モードごと', MODE_CASES],
  ['実データ: 配信先の制約', DELIVERY_CASES],
]);
