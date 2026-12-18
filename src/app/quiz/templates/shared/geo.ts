import type { Kanko, Ward } from '../../../data/types';
import { WARDS } from '../../../data/types';
import type { Datasets, Level } from '../../question';
import { sample, type Rng } from '../../lib/rng';
import { memoByObject } from './common';

interface Point {
  lat: number;
  lon: number;
}

interface PointSum extends Point {
  n: number;
}

const EARTH_RADIUS_KM = 6371;
const rad = (x: number) => (x * Math.PI) / 180;

/** 大円距離の計算に使う、2 点間の haversine の値。 */
function haversine(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  return (
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  );
}

/** 2 点間の大円距離（km）。 */
export function distanceKm(a: Point, b: Point): number {
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine(a, b)));
}

function addPoint(s: PointSum, lat: number, lon: number): PointSum {
  return { lat: s.lat + lat, lon: s.lon + lon, n: s.n + 1 };
}

/** 区ごとの座標の合計と件数（区は最初に出てきた順）。 */
function sumByWard(items: readonly Kanko[]): Map<Ward, PointSum> {
  const sum = new Map<Ward, PointSum>();
  for (const k of items)
    sum.set(k.ward, addPoint(sum.get(k.ward) ?? { lat: 0, lon: 0, n: 0 }, k.lat, k.lon));
  return sum;
}

function averages(sum: Map<Ward, PointSum>): Map<Ward, Point> {
  return new Map([...sum].map(([w, s]) => [w, { lat: s.lat / s.n, lon: s.lon / s.n }]));
}

const centroidsOf = memoByObject((items: Kanko[]): Map<Ward, Point> => averages(sumByWard(items)));

/** 区の中心（京都府観光施設一覧の、その区の施設の座標の平均）。観光施設のデータが無ければ空。 */
export function wardCentroids(d: Datasets): Map<Ward, Point> {
  return d.kanko ? centroidsOf(d.kanko.items) : new Map();
}

function hasAllCentroids(c: Map<Ward, Point>, wards: readonly Ward[]): boolean {
  return wards.every((w) => c.has(w));
}

/** ward の中心から近い順に並べた区。 */
function sortByDistance(wards: readonly Ward[], c: Map<Ward, Point>, ward: Ward): Ward[] {
  const from = c.get(ward)!;
  return [...wards].sort((a, b) => distanceKm(from, c.get(a)!) - distanceKm(from, c.get(b)!));
}

function nearOrFar(byDistance: readonly Ward[], level: Level): Ward[] {
  return level === 'hard' ? byDistance.slice(0, 3) : byDistance.slice(-3);
}

/**
 * 「何区？」の誤答 3 つ。かんたんは中心が遠い区、むずかしいは近い区、ふつうはランダム。
 * 区の中心が求められない（観光施設のデータが無い）ときはランダム。
 */
export function wardDistractors(d: Datasets, ward: Ward, level: Level, rng: Rng): Ward[] {
  const others = WARDS.filter((w) => w !== ward);
  const c = wardCentroids(d);
  return level === 'normal' || !hasAllCentroids(c, [ward, ...others])
    ? sample(others, 3, rng)
    : nearOrFar(sortByDistance(others, c, ward), level);
}
