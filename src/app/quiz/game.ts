import type { DatasetKey, Datasets, Level, Question } from './question';
import { fail } from './lib/fail';
import { hashSeed, mulberry32, shuffle, type Rng } from './lib/rng';
import type { AnyTemplate } from './templates/shared/common';
import { KAKEI_TEMPLATES } from './templates/kakei';
import { KANKO_TEMPLATES } from './templates/kanko';
import { MEISHO_TEMPLATES } from './templates/meisho';
import { OMIYAGE_TEMPLATES } from './templates/omiyage';
import { SANGYO_TEMPLATES } from './templates/sangyo';
import { SHAJI_TEMPLATES } from './templates/shaji';

export const QUESTIONS_PER_GAME = 5;

export type ModeId = Level | 'daily';

export interface ModeDef {
  id: ModeId;
  label: string;
  description: string;
  level: Level;
  needs: DatasetKey[];
  templates: AnyTemplate[];
}

const ALL_TEMPLATES: AnyTemplate[] = [
  ...OMIYAGE_TEMPLATES,
  ...MEISHO_TEMPLATES,
  ...KAKEI_TEMPLATES,
  ...KANKO_TEMPLATES,
  ...SHAJI_TEMPLATES,
  ...SANGYO_TEMPLATES,
];
const ALL_NEEDS: DatasetKey[] = ['omiyage', 'meisho', 'kakei', 'kanko', 'shaji', 'sangyo'];

// どのモードも全データ・全型から出す。難易度で変わるのは、選択肢の紛らわしさと題材の有名さ。
export const MODES: ModeDef[] = [
  {
    id: 'easy',
    label: 'かんたん',
    description: '有名どころが中心。誤答は種類や場所が離れていて、見当がつけやすい。',
    level: 'easy',
    needs: ALL_NEEDS,
    templates: ALL_TEMPLATES,
  },
  {
    id: 'normal',
    label: 'ふつう',
    description: '京都に何度か来た人向け。誤答はほどほどに紛らわしい。',
    level: 'normal',
    needs: ALL_NEEDS,
    templates: ALL_TEMPLATES,
  },
  {
    id: 'hard',
    label: 'むずかしい',
    description: '誤答は隣の区、近所の寺社、前後の順位、隣の時代。説明文も短い。',
    level: 'hard',
    needs: ALL_NEEDS,
    templates: ALL_TEMPLATES,
  },
  {
    id: 'daily',
    label: '今日の5問',
    description: '「ふつう」から日替わりで 5 問。同じ日なら誰でも同じ問題です。',
    level: 'normal',
    needs: ALL_NEEDS,
    templates: ALL_TEMPLATES,
  },
];

export function modeById(id: ModeId): ModeDef {
  return MODES.find((x) => x.id === id) ?? fail(`未知のモード: ${id}`);
}

/** 1 つのテンプレートで、作れない対象が続いたら諦める回数。 */
const MAX_TRIES_PER_TURN = 40;

interface BuildContext {
  d: Datasets;
  rng: Rng;
  level: Level;
}

const entityKey = (t: AnyTemplate, e: unknown) => `${t.needs}:${t.key(e)}`;

type Candidates = Map<AnyTemplate, readonly unknown[]>;

/** 対象があるテンプレートを、乱数で決めた順番に並べる。 */
function activeTemplates(
  templates: readonly AnyTemplate[],
  cands: Candidates,
  rng: Rng,
): AnyTemplate[] {
  return shuffle(
    templates.filter((t) => cands.get(t)!.length > 0),
    rng,
  );
}

/** テンプレートごとの、対象の待ち行列（順番は乱数で決める。末尾から取り出す）。 */
function queuesOf(active: readonly AnyTemplate[], cands: Candidates, rng: Rng) {
  return new Map(active.map((t) => [t, shuffle(cands.get(t)!, rng)]));
}

function candidatesOf(templates: readonly AnyTemplate[], ctx: BuildContext): Candidates {
  return new Map(templates.map((t) => [t, t.candidates(ctx.d, ctx.level)]));
}

/**
 * 1 プレイ分の問題を、テンプレートを順番に回しながら作る。
 * 同じデータセットの同じ対象は、テンプレートが違っても 1 回だけ（解説が別の問題の答えになるため）。
 */
class GameBuilder {
  private readonly active: AnyTemplate[];
  private readonly queues: Map<AnyTemplate, unknown[]>;
  private readonly used = new Set<string>();
  private readonly out: Question[] = [];
  private turn = 0;

  constructor(
    templates: readonly AnyTemplate[],
    cands: Candidates,
    private readonly ctx: BuildContext,
  ) {
    this.active = activeTemplates(templates, cands, ctx.rng);
    this.queues = queuesOf(this.active, cands, ctx.rng);
  }

  build(n: number): Question[] {
    while (this.out.length < n && this.active.length > 0) this.playTurn();
    return this.out;
  }

  /** 順番のテンプレートで 1 問作る。作れなければ、そのテンプレートを順番から外す。 */
  private playTurn(): void {
    const idx = this.turn % this.active.length;
    const built = this.tryTemplate(this.active[idx]);
    return built ? this.accept(built) : this.retire(idx);
  }

  private accept(q: Question): void {
    this.out.push(q);
    this.turn++;
  }

  private retire(idx: number): void {
    this.active.splice(idx, 1);
  }

  private tryTemplate(t: AnyTemplate): Question | null {
    const queue = this.queues.get(t)!;
    let built: Question | null = null;
    for (let tries = 0; queue.length > 0 && !built && tries < MAX_TRIES_PER_TURN; tries++)
      built = this.tryEntity(t, queue.pop());
    return built;
  }

  /** 使用済みの対象は作らずに null（1 回の試行として数える）。 */
  private tryEntity(t: AnyTemplate, e: unknown): Question | null {
    const entity = entityKey(t, e);
    return this.used.has(entity) ? null : this.buildEntity(t, e, entity);
  }

  private buildEntity(t: AnyTemplate, e: unknown, entity: string): Question | null {
    const built: Question | null = t.build(e, this.ctx.d, this.ctx.rng, this.ctx.level);
    return built && this.markUsed(built, entity);
  }

  private markUsed(q: Question, entity: string): Question {
    this.used.add(entity);
    return q;
  }
}

/** テンプレートを順番に回しながら n 問を作る。 */
export function buildGame(
  templates: readonly AnyTemplate[],
  d: Datasets,
  rng: Rng,
  level: Level = 'normal',
  n = QUESTIONS_PER_GAME,
): Question[] {
  const ctx: BuildContext = { d, rng, level };
  return new GameBuilder(templates, candidatesOf(templates, ctx), ctx).build(n);
}

/** 日本時間の日付（YYYY-MM-DD）。 */
export function jstDate(now: Date): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** テンプレートをデータセットごとにまとめる（データセットは最初に出てきた順）。 */
function groupByNeeds(templates: readonly AnyTemplate[]): Map<DatasetKey, AnyTemplate[]> {
  const keys = [...new Set(templates.map((t) => t.needs))];
  return new Map(keys.map((k) => [k, templates.filter((t) => t.needs === k)]));
}

/** 日替わりの 5 問。データセットを 5 つ選び、それぞれから 1 問。日付が同じなら同じ問題になる。 */
export function buildDaily(
  date: string,
  templates: readonly AnyTemplate[],
  d: Datasets,
  level: Level = 'normal',
): Question[] {
  const rng = mulberry32(hashSeed(`daily:${date}`));
  const groups = groupByNeeds(templates);
  const one = (key: DatasetKey) => buildGame(groups.get(key)!, d, rng, level, 1);
  return shuffle([...groups.keys()], rng).reduce<Question[]>((out, k) => addDaily(out, k, one), []);
}

/** 5 問そろうまで、データセットごとに 1 問ずつ足す（そろったら、残りのデータセットでは作らない）。 */
function addDaily(
  out: Question[],
  key: DatasetKey,
  one: (key: DatasetKey) => Question[],
): Question[] {
  return out.length === QUESTIONS_PER_GAME ? out : [...out, ...one(key)];
}

export function startGame(mode: ModeId, d: Datasets, now: Date, rng: Rng): Question[] {
  const m = modeById(mode);
  return mode === 'daily'
    ? buildDaily(jstDate(now), m.templates, d, m.level)
    : buildGame(m.templates, d, rng, m.level);
}

/** 正答率で決まる称号。上から順に、最初に当てはまったもの。 */
const RANKS: readonly (readonly [(ratio: number) => boolean, string])[] = [
  [(r) => r === 1, 'いけず問答の免許皆伝'],
  [(r) => r >= 0.8, '洛中のお人'],
  [(r) => r >= 0.6, 'ぶぶ漬けの意味がわかる人'],
  [(r) => r >= 0.4, 'まだまだ観光客'],
  [(r) => r > 0, 'いちげんさん'],
];

export function rankFor(score: number, total: number): string {
  const ratio = total === 0 ? 0 : score / total;
  return RANKS.find(([fits]) => fits(ratio))?.[1] ?? '修学旅行生';
}
