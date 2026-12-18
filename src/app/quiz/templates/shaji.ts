import type { Photo, Shaji } from '../../data/types';
import { makeQuestion, type QuestionSpec } from '../lib/make';
import type { Level, Media } from '../question';
import { shuffle, type Rng } from '../lib/rng';
import { containsLoosely } from '../lib/text';
import { baseSpec, defineTemplate, inRange, type AnyTemplate } from './shared/common';
import { distanceKm } from './shared/geo';

interface ShajiSource {
  shaji?: { items: Shaji[] };
}

const items = (d: ShajiSource) => d.shaji?.items ?? [];

const KIND_NOUN: Record<Shaji['kind'], string> = { tera: '寺', jinja: '神社', shiro: '城' };

/** 誤答は正解からこれ以上離れたものに限る（同じ境内の塔頭・摂社が写り込むと正解が 2 つになるため）。 */
const PHOTO_MIN_KM = 0.5;
/** むずかしいは、この距離までの近所の寺社を誤答にする。 */
const PHOTO_HARD_MAX_KM = 3;

/**
 * 有名さ＝その寺社の記事がある Wikipedia などの言語版の数（Wikidata の sitelinks）。
 * 写真の題材は、かんたんは 10 以上（清水寺 77・鹿苑寺 57・東福寺 23 など）、ふつうは 3 以上、むずかしいは全部。
 */
const PHOTO_MIN_FAME: Record<Level, number> = { easy: 10, normal: 3, hard: 0 };
/** 世界遺産の誤答。かんたんは無名な寺社、むずかしいは構成資産でない有名な寺社。 */
const HERITAGE_DISTRACTOR: Record<Level, (x: Shaji) => boolean> = {
  easy: (x) => x.sitelinks <= 3,
  normal: () => true,
  hard: (x) => x.sitelinks >= 10,
};

/** 「安養寺（東山区）」→「安養寺」。区で区別した同名の寺社を見分ける。 */
const baseName = (name: string) => name.replace(/（[^（）]+区）$/, '');

const whereOf = (ward: Shaji['ward']) => (ward ? `京都市${ward}区` : '京都市');

const isOther = ({ qid: a }: Shaji, { qid: b }: Shaji) => a !== b;
const sameKind = ({ kind: a }: Shaji, { kind: b }: Shaji) => a === b;
/** 名前が別物か（同名の別の区の寺社や、名前がもう一方を含むものを除く） */
const distinctNames = ({ name: a }: Shaji, { name: b }: Shaji) =>
  baseName(a) !== baseName(b) && !containsLoosely(a, b) && !containsLoosely(b, a);

const photoMaxKm = (level: Level) => (level === 'hard' ? PHOTO_HARD_MAX_KM : Infinity);

/** 写真の問題の誤答にできる寺社（同じ種類で、離れていて、名前が紛れないもの） */
const photoMatch = (s: Shaji, maxKm: number) => (x: Shaji) =>
  isOther(x, s) &&
  sameKind(x, s) &&
  inRange(distanceKm(s, x), PHOTO_MIN_KM, maxKm) &&
  distinctNames(x, s);

const photoPool = (s: Shaji, d: ShajiSource, level: Level) =>
  items(d).filter(photoMatch(s, photoMaxKm(level)));

const photoMedia = (photo: Photo, noun: string): Media => ({
  kind: 'photo',
  photo,
  alt: `${noun}の写真（Wikimedia Commons）`,
});

const credit = ({ author, license }: Photo) => `${author}（${license}）`;

function photoView({ kind, name, ward, photo }: Shaji) {
  const noun = KIND_NOUN[kind];
  return {
    prompt: `写真の${noun}は？`,
    media: photoMedia(photo!, noun),
    explanation: `${name}（${whereOf(ward)}）。写真：${credit(photo!)}、Wikimedia Commons。`,
  };
}

function photoSpec(s: Shaji, pool: Shaji[], rng: Rng): QuestionSpec {
  const { qid, name } = s;
  return {
    ...baseSpec('shaji.photo', qid, name, ['wikidata', 'commons']),
    ...photoView(s),
    distractors: shuffle(pool, rng).map((x) => x.name),
  };
}

const photo = defineTemplate<Shaji>({
  id: 'shaji.photo',
  needs: 'shaji',
  candidates: (d, level = 'normal') =>
    items(d).filter((s) => s.photo !== null && s.sitelinks >= PHOTO_MIN_FAME[level]),
  key: (s) => s.qid,
  build: (s, d, rng, level = 'normal') =>
    makeQuestion(photoSpec(s, photoPool(s, d, level), rng), rng),
});

const isAsset = (x: Shaji) => x.worldHeritage === true;
const isKnownNonAsset = (x: Shaji) => x.worldHeritage === false;
const photoFirst = (a: Shaji, b: Shaji) => Number(b.photo !== null) - Number(a.photo !== null);

const assetNames = (d: ShajiSource) =>
  items(d)
    .filter(isAsset)
    .map((x) => x.name);

/** 構成資産でないと分かっている（false）ものだけを誤答にする。写真があるものを優先する。 */
function heritagePool(d: ShajiSource, level: Level, rng: Rng): Shaji[] {
  const fits = HERITAGE_DISTRACTOR[level];
  const eligible = items(d).filter((x) => isKnownNonAsset(x) && fits(x));
  return shuffle(eligible, rng).sort(photoFirst);
}

function heritageText(name: string, assets: string[]) {
  return {
    prompt: '世界遺産「古都京都の文化財」の構成資産はどれ？',
    explanation: `「${name}」は構成資産の一つ。京都市内の構成資産は ${assets.length} 件：${assets.join('、')}（Wikidata による）。`,
  };
}

function heritageSpec(s: Shaji, d: ShajiSource, rng: Rng, level: Level): QuestionSpec {
  const { qid, name } = s;
  return {
    ...baseSpec('shaji.worldHeritage', qid, name, ['wikidata']),
    ...heritageText(name, assetNames(d)),
    distractors: heritagePool(d, level, rng).map((x) => x.name),
  };
}

const worldHeritage = defineTemplate<Shaji>({
  id: 'shaji.worldHeritage',
  needs: 'shaji',
  candidates: (d) => items(d).filter(isAsset),
  key: (s) => s.qid,
  build: (s, d, rng, level = 'normal') => makeQuestion(heritageSpec(s, d, rng, level), rng),
});

export const SHAJI_TEMPLATES: AnyTemplate[] = [photo, worldHeritage];
