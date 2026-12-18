import { Service } from '@angular/core';
import type { DatasetKey, Datasets } from '../quiz/question';

/** 取得できなかったとき（HTTP のエラー）は、どのデータかが分かる失敗にする。 */
function jsonOf(res: Response, key: DatasetKey): Promise<unknown> {
  return res.ok
    ? res.json()
    : Promise.reject(new Error(`データ ${key} を読み込めませんでした（HTTP ${res.status}）`));
}

/** public/data/*.json を読む。base href からの相対パスなので、どのサブパスに置いても動く。 */
@Service()
export class DataService {
  private readonly cache = new Map<DatasetKey, Promise<unknown>>();

  async load(keys: readonly DatasetKey[]): Promise<Datasets> {
    const entries = await Promise.all(keys.map(async (k) => [k, await this.one(k)] as const));
    return Object.fromEntries(entries) as Datasets;
  }

  private one(key: DatasetKey): Promise<unknown> {
    return this.cache.get(key) ?? this.fetchAndCache(key);
  }

  private fetchAndCache(key: DatasetKey): Promise<unknown> {
    const p = fetch(`data/${key}.json`).then((res) => jsonOf(res, key));
    this.forgetOnFailure(key, p);
    this.cache.set(key, p);
    return p;
  }

  /** 失敗したものは次に取り直せるよう、キャッシュから外す */
  private forgetOnFailure(key: DatasetKey, p: Promise<unknown>): void {
    p.catch(() => this.cache.delete(key));
  }
}
