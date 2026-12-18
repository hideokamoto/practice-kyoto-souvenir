import type { KakeiItem, Kanko, Meisho, Omiyage, Photo, Shaji, SourceMeta } from '../../data/types';

type IdName = 'id' | 'name';
type KankoRequired = 'id' | 'name' | 'lat' | 'lon';
type KakeiRequired = 'item' | 'kyotoRank';
type ShajiRequired = 'qid' | 'name' | 'lat' | 'lon';

const META_REST = {
  publisher: 'p',
  url: 'https://example.com/',
  license: 'CC BY 4.0',
  licenseUrl: null,
  retrievedAt: '2026-10-25',
  note: '',
};

export const meta = (id: string): SourceMeta => ({ id, title: id, ...META_REST });

export const omiyage = (o: Partial<Omiyage> & Pick<Omiyage, IdName>): Omiyage => ({
  kana: '',
  description: `${o.name}の説明。京都の名物として知られる。`,
  genre: 'meibutsu',
  ...o,
});

/** 名前の全角空白より前（「清水寺 本堂」なら「清水寺」）を施設とし、その説明文を作る */
const meishoBase = (name: string) => {
  const base = name.split('　')[0];
  return { base, description: `${base}にある建物。由緒ある建物として知られる。` };
};

const MEISHO_REST = {
  genre: 'kenzobutsu',
  era: null,
  designation: null,
  ward: null,
} satisfies Partial<Meisho>;

export const meisho = (m: Partial<Meisho> & Pick<Meisho, IdName>): Meisho => ({
  kana: '',
  ...meishoBase(m.name),
  ...MEISHO_REST,
  ...m,
});

export const kanko = (k: Partial<Kanko> & Pick<Kanko, KankoRequired>): Kanko => ({
  kana: '',
  ward: '左京',
  description: `${k.name}の説明。`,
  ...k,
});

const KAKEI_DEFAULTS = {
  group: 'g',
  measure: 'amount',
  unit: '円',
  cities: 52,
  kyotoValue: 1000,
} satisfies Partial<KakeiItem>;

export const kakei = (k: Partial<KakeiItem> & Pick<KakeiItem, KakeiRequired>): KakeiItem => ({
  ...KAKEI_DEFAULTS,
  top: { city: '堺市', value: 2000 },
  ...k,
});

const PHOTO_SIZE = { width: 960, height: 640 };
const PHOTO_CREDIT = {
  author: '撮影者',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
};

export const photo = (name: string): Photo => ({
  thumb: `https://upload.wikimedia.org/wikipedia/commons/thumb/x/xx/${name}.jpg/960px-${name}.jpg`,
  ...PHOTO_SIZE,
  page: `https://commons.wikimedia.org/wiki/File:${name}.jpg`,
  ...PHOTO_CREDIT,
});

const SHAJI_DEFAULTS = {
  kind: 'tera',
  ward: null,
  inception: null,
  worldHeritage: false,
} satisfies Partial<Shaji>;

export const shaji = (s: Partial<Shaji> & Pick<Shaji, ShajiRequired>): Shaji => ({
  ...SHAJI_DEFAULTS,
  photo: photo(s.qid),
  sitelinks: 5,
  ...s,
});
