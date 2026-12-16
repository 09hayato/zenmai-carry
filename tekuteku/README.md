# てくてく箱庭（仮）

ジャンプできないキャラで、箱庭サイズのコースを歩いてゴールの旗をめざす3Dゲーム。

- 起動: `tekuteku/index.html`（three.js を CDN から読み込み。GitHub Pages なら `/tekuteku/`）
- 操作: スマホは画面左半分をなぞって移動・右半分をなぞってカメラ回転・2本指で拡大縮小。PCは WASD/矢印で移動、ドラッグ/Q・E で回転、ホイールで拡大縮小
- ルール: 段差は半ブロック(0.5)まで登れる。ジャンプなし。穴に落ちる・トゲに当たるとスタートへ戻る
- コース: `courses.js`（文字=高さ×0.5）。追加後は `node tekuteku/tools/validate.mjs` で到達可能・詰みなしを確認
- キャラは仮（どんぐり隊員、プリミティブ製）。本番は Blender + Mixamo で作って `makeHero()` を差し替える
- 素材: Kenney "Platformer Kit" (CC0)。使用分のみ `assets/models/` に同梱（ライセンス: `assets/KENNEY_LICENSE.txt`）
