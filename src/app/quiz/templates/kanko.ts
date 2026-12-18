import type { Kanko } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Datasets, Level, Media, Question } from '../question';
import { shuffle, type Rng } from '../lib/rng';
import { containsLoosely, excerpt } from '../lib/text';
import { baseSpec, defineTemplate, inRange, type AnyTemplate } from './shared/common';
import { distanceKm, wardDistractors } from './shared/geo';
import { wardLeaks } from './meisho';

export { distanceKm, wardCentroids } from './shared/geo';

interface KankoSource {
  kanko?: { items: Kanko[] };
}

const items = (d: KankoSource) => d.kanko?.items ?? [];

const km = (d: number) => `約${d.toFixed(1)}km`;

/** 航空写真で見て分かる見込みのある施設（寺社・城・庭園など）だけを対象にする。 */
const AERIAL_NAME = /(寺|神社|神宮|大社|宮|城|御所|離宮|庭園|塔|山荘|大橋)$/;
/**
 * 誤答にする施設の、正解からの距離（km）。1.5km 未満は写真の端に写り込むと正解が 2 つになるので使わない。
 * かんたんは遠い施設、むずかしいは近所の施設を誤答にする。
 */
const AERIAL_RANGE: Record<Level, [number, number]> = {
  easy: [5, Infinity],
  normal: [1.5, Infinity],
  hard: [1.5, 4],
};

const aerialCandidates = (d: KankoSource): Kanko[] =>
  items(d).filter((k) => AERIAL_NAME.test(k.name));

const isOther = (a: Kanko, b: Kanko) => a.id !== b.id;

/** k 以外で、k からの距離が min〜max km の施設 */
const within = (k: Kanko, min: number, max: number) => (x: Kanko) =>
  isOther(x, k) && inRange(distanceKm(k, x), min, max);

function aerialPool(k: Kanko, d: KankoSource, level: Level): Kanko[] {
  const [min, max] = AERIAL_RANGE[level];
  return aerialCandidates(d).filter(within(k, min, max));
}

const aerialMedia = (lat: number, lon: number): Media => ({
  kind: 'aerial',
  lat,
  lon,
  zoom: 17,
  alt: '国土地理院の航空写真。中心に赤い印。',
});

function aerialView({ lat, lon, name, ward, description }: Kanko) {
  return {
    prompt: '航空写真の中心（赤い印）にあるのは？',
    media: aerialMedia(lat, lon),
    explanation: `${name}（京都市${ward}区）。${excerpt(description, 100)}`,
  };
}

function aerialSpec(k: Kanko, pool: Kanko[], rng: Rng): QuestionSpec {
  const { id, name } = k;
  return {
    ...baseSpec('kanko.aerial', id, name, ['kyoto-kanko', 'gsi']),
    ...aerialView(k),
    distractors: shuffle(pool, rng).map((x) => x.name),
  };
}

const aerial = defineTemplate<Kanko>({
  id: 'kanko.aerial',
  needs: 'kanko',
  candidates: aerialCandidates,
  key: (k) => k.id,
  build: (k, d, rng, level = 'normal') =>
    makeQuestion(aerialSpec(k, aerialPool(k, d, level), rng), rng),
});

function wardText({ name, ward, description }: Kanko) {
  return {
    prompt: `「${name}」があるのは何区？`,
    explanation: `「${name}」は京都市${ward}区にあります。${excerpt(description, 80)}`,
  };
}

function wardSpec(k: Kanko, d: Datasets, rng: Rng, level: Level): QuestionSpec {
  const { id, ward } = k;
  return {
    ...baseSpec('kanko.ward', id, `${ward}区`, ['kyoto-kanko']),
    ...wardText(k),
    distractors: wardDistractors(d, ward, level, rng).map((w) => `${w}区`),
  };
}

const ward = defineTemplate<Kanko>({
  id: 'kanko.ward',
  needs: 'kanko',
  // ホテルや店の所在区は京都の知識では解けないので、寺社などの名所に限る
  candidates: (d) => aerialCandidates(d).filter((k) => !wardLeaks(k.name, k.ward)),
  key: (k) => k.id,
  build: (k, d, rng, level = 'normal') => makeQuestion(wardSpec(k, d, rng, level), rng),
});

const NEAREST_MAX_KM = 3;
/**
 * 誤答にする施設の距離を、正解の距離 a から決める。どの段階でも a の 1.6 倍以上
 * （座標の誤差で順位が入れ替わらないように）。かんたんは 3 倍以上、むずかしいは近所の施設に限る。
 */
const FAR_RANGE: Record<Level, (a: number) => [number, number]> = {
  easy: (a) => [a * 3, 8],
  normal: (a) => [a * 1.6, 8],
  hard: (a) => [a * 1.6, Math.max(3, a * 2.5)],
};

/** 施設と、起点からの距離（km） */
interface Ranked {
  x: Kanko;
  d: number;
}

const byDistance = (a: Ranked, b: Ranked) => a.d - b.d;

/** 名前がもう一方を含まない、別の施設（「〇〇寺」と「〇〇寺 本堂」のような組を除く） */
const unrelatedTo = (k: Kanko) => (x: Kanko) => isOther(x, k) && !namesOverlap(x, k);
const namesOverlap = ({ name: a }: Kanko, { name: b }: Kanko) =>
  containsLoosely(a, b) || containsLoosely(b, a);

/** 起点 k 以外の名所を、k から近い順に並べる */
function rankedFrom(k: Kanko, d: KankoSource): Ranked[] {
  return aerialCandidates(d)
    .filter(unrelatedTo(k))
    .map((x) => ({ x, d: distanceKm(k, x) }))
    .sort(byDistance);
}

const tooFar = (near?: Ranked) => !near || near.d > NEAREST_MAX_KM;

/** 誤答にする 3 つ（距離が FAR_RANGE に入るもの） */
function farFrom(others: Ranked[], near: Ranked, level: Level, rng: Rng): Ranked[] {
  const [min, max] = FAR_RANGE[level](near.d);
  const inBand = others.filter((o) => inRange(o.d, min, max));
  return shuffle(inBand, rng).slice(0, 3);
}

const namesOf = (rs: Ranked[]) => rs.map((o) => o.x.name);
const listed = (rs: Ranked[]) =>
  rs
    .sort(byDistance)
    .map((o) => `${o.x.name} ${km(o.d)}`)
    .join('、');

function nearestText(name: string, near: Ranked, far: Ranked[]) {
  return {
    prompt: `「${name}」から直線距離でいちばん近いのは？`,
    explanation: `「${name}」からの直線距離：${listed([near, ...far])}（座標は京都府観光施設一覧による）。`,
  };
}

function nearestSpec(k: Kanko, near: Ranked, far: Ranked[]): QuestionSpec {
  const [{ id, name }, { x }] = [k, near];
  return {
    ...baseSpec('kanko.nearest', id, x.name, ['kyoto-kanko']),
    ...nearestText(name, near, far),
    distractors: namesOf(far),
  };
}

const hasThree = (xs: readonly unknown[]) => xs.length >= 3;

function withFar(k: Kanko, near: Ranked, far: Ranked[], rng: Rng): Question | null {
  return hasThree(far) ? makeQuestion(nearestSpec(k, near, far), rng) : null;
}

function nearestFrom(k: Kanko, others: Ranked[], rng: Rng, level: Level): Question | null {
  const [near] = others;
  return tooFar(near) ? null : withFar(k, near, farFrom(others, near, level, rng), rng);
}

const nearest = defineTemplate<Kanko>({
  id: 'kanko.nearest',
  needs: 'kanko',
  // 起点も選択肢も、寺社などの名所に限る（ホテルや店は京都の知識では解けないため）
  candidates: aerialCandidates,
  key: (k) => k.id,
  build: (k, d, rng, level = 'normal') => nearestFrom(k, rankedFrom(k, d), rng, level),
});

export const KANKO_TEMPLATES: AnyTemplate[] = [aerial, ward, nearest];
