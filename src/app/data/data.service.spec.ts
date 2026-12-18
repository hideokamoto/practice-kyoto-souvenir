import { TestBed } from '@angular/core/testing';
import { DataService } from './data.service';

/** 呼ばれた URL をそのまま items に入れた JSON を返す fetch */
const echoUrl = async (url: unknown) =>
  new Response(JSON.stringify({ meta: [], items: [String(url)] }));

const calledUrls = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => String(c[0])).sort();

/** omiyage と kakei を読み、続けて omiyage だけを読む */
async function loadTwice() {
  const svc = TestBed.inject(DataService);
  return [await svc.load(['omiyage', 'kakei']), await svc.load(['omiyage'])];
}

async function cachesEachFile(): Promise<void> {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(echoUrl);
  const [a, b] = await loadTwice();
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(calledUrls(fetchSpy)).toEqual(['data/kakei.json', 'data/omiyage.json']);
  expect(a.omiyage).toBe(b.omiyage);
}

/** 1 回目は 503、2 回目は成功する fetch */
const failOnce = () =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response('x', { status: 503 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ meta: [], items: [] })));

async function retriesAfterFailure(): Promise<void> {
  const fetchSpy = failOnce();
  const svc = TestBed.inject(DataService);
  await expect(svc.load(['meisho'])).rejects.toThrow(/meisho/);
  await expect(svc.load(['meisho'])).resolves.toBeTruthy();
  expect(fetchSpy).toHaveBeenCalledTimes(2);
}

const CASES: [string, () => Promise<void>][] = [
  ['data/<名前>.json を読み、同じデータは 1 回しか取りに行かない', cachesEachFile],
  ['読み込みに失敗したら例外にし、次は取り直す', retriesAfterFailure],
];

describe('DataService', () => {
  afterEach(() => vi.restoreAllMocks());
  for (const [name, fn] of CASES) it(name, fn);
});
