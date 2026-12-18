/** テスト名と、そのテストの本体 */
export type Case = [string, () => void | Promise<void>];

/** describe の本体として、cases を順に it で登録する */
export function itEach(cases: readonly Case[]): () => void {
  return () => cases.forEach(([name, fn]) => it(name, fn));
}

/** [describe 名, テスト一覧] を順に describe として登録する */
export function describeEach(suites: readonly [string, readonly Case[]][]): void {
  for (const [name, cases] of suites) describe(name, itEach(cases));
}
