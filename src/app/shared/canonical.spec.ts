import { APP_URL } from './app-info';
import { canonicalRedirect } from './canonical';

const at = (href: string) => {
  const u = new URL(href);
  return { hostname: u.hostname, search: u.search, hash: u.hash };
};

function redirectsProduction(): void {
  expect(canonicalRedirect(at('https://kyoto-app.netlify.app/'))).toBe(APP_URL);
}

function keepsHashAndQuery(): void {
  expect(canonicalRedirect(at('https://kyoto-app.netlify.app/?ref=x#/credits'))).toBe(
    `${APP_URL}?ref=x#/credits`,
  );
}

function staysPut(href: string): void {
  expect(canonicalRedirect(at(href))).toBeNull();
}

const CASES: [string, () => void][] = [
  ['Netlify の本番ドメインなら、正式な URL を返す', redirectsProduction],
  ['画面（ハッシュ）とクエリはそのまま引き継ぐ', keepsHashAndQuery],
];

const STAY = [
  'https://games.hidetaka.dev/kyoto-ikezu-quiz/',
  'https://deploy-preview-16--kyoto-app.netlify.app/',
  'https://main--kyoto-app.netlify.app/',
  'http://localhost:4200/',
  'http://127.0.0.1:4173/',
];

describe('canonicalRedirect（Netlify の本番ドメインに直接来たら games.hidetaka.dev へ移す）', () => {
  for (const [name, fn] of CASES) it(name, fn);
  it.each(STAY)('%s では移さない（正式な URL・デプロイプレビュー・手元）', staysPut);
});
