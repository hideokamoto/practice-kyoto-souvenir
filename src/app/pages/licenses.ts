import { Component, OnInit, signal } from '@angular/core';

/** 取得できなかったとき（HTTP のエラー）は失敗にする。 */
function textOf(res: Response): Promise<string> {
  return res.ok ? res.text() : Promise.reject(new Error(String(res.status)));
}

/** ビルド時に Angular CLI が出力する 3rdpartylicenses.txt（同梱ライブラリのライセンス）を表示する。 */
@Component({
  selector: 'app-licenses',
  template: `
    <h1>ライセンス</h1>
    <p>このアプリに同梱しているライブラリのライセンスは次のとおりです。</p>
    @if (text(); as t) {
      <pre>{{ t }}</pre>
    } @else {
      <p>{{ error() ?? '読み込み中…' }}</p>
    }
  `,
  styleUrl: './licenses.css',
})
export class LicensesPage implements OnInit {
  readonly text = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.text.set(await fetch('3rdpartylicenses.txt').then(textOf));
    } catch {
      this.error.set('ライセンス一覧は本番ビルドでのみ表示されます。');
    }
  }
}
