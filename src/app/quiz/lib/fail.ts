/** 式の中で例外を投げる（`値 ?? fail('…')` のように使う）。 */
export function fail(message: string): never {
  throw new Error(message);
}
