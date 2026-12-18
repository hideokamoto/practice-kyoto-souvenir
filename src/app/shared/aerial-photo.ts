import { Component, computed, input } from '@angular/core';
import { GSI_PHOTO_URL, GSI_TILES_PAGE, tilePosition } from './tiles';

const TILE = 256;
/** 中心のタイルから見た、上下左右の隣のタイルのずれ */
const NEIGHBORS = [-1, 0, 1];

interface Tile {
  src: string;
  left: number;
  top: number;
}

/** 地点を含むタイルを中心に、3×3 枚のタイル（上の段の左から順）。 */
function tileGrid(p: { x: number; y: number }, zoom: number): Tile[] {
  const tx = Math.floor(p.x);
  const ty = Math.floor(p.y);
  return NEIGHBORS.flatMap((dy) => NEIGHBORS.map((dx) => tileAt(zoom, tx, ty, dx, dy)));
}

/** 中心のタイル (tx, ty) から (dx, dy) ずれたタイルと、3×3 の並びの中での位置。 */
function tileAt(zoom: number, tx: number, ty: number, dx: number, dy: number): Tile {
  return {
    src: GSI_PHOTO_URL(zoom, tx + dx, ty + dy),
    left: (dx + 1) * TILE,
    top: (dy + 1) * TILE,
  };
}

/** 地理院タイル（航空写真）を 3×3 枚並べ、指定した地点が枠の中心に来るように表示する。 */
@Component({
  selector: 'app-aerial-photo',
  template: `
    <figure class="aerial" role="img" [attr.aria-label]="alt()">
      <div class="layer" [style.margin-left.px]="-offset().x" [style.margin-top.px]="-offset().y">
        @for (t of tiles(); track t.src) {
          <img
            [src]="t.src"
            alt=""
            [style.left.px]="t.left"
            [style.top.px]="t.top"
            width="256"
            height="256"
          />
        }
      </div>
      <span class="marker" aria-hidden="true"></span>
      <figcaption>
        <a [href]="tilesPage" target="_blank" rel="noopener noreferrer"
          >国土地理院（地理院タイル）</a
        >
      </figcaption>
    </figure>
  `,
  styleUrl: './aerial-photo.css',
})
export class AerialPhoto {
  readonly lat = input.required<number>();
  readonly lon = input.required<number>();
  readonly zoom = input(17);
  readonly alt = input('');
  readonly tilesPage = GSI_TILES_PAGE;

  readonly pos = computed(() => tilePosition(this.lat(), this.lon(), this.zoom()));

  /** 3×3 の並びの中で、地点が左上から何ピクセルの位置にあるか */
  readonly offset = computed(() => {
    const p = this.pos();
    return { x: TILE + (p.x - Math.floor(p.x)) * TILE, y: TILE + (p.y - Math.floor(p.y)) * TILE };
  });

  readonly tiles = computed(() => tileGrid(this.pos(), this.zoom()));
}
