# ゼンマイ・キャリー：Blender と Mixamo の手順

`make_models.py` が models.js（コード版）と同じ寸法・配色で GLB / FBX を作る。コンテナに Blender が無いので、このスクリプトは構文チェックだけ済んでいて、実際の実行は未確認。動かなかった時はエラー文をそのまま送ってほしい。

## 1. 用意するもの
- Blender 4.2 以降（無料、blender.org）
- Mixamo（mixamo.com、Adobe アカウントが必要、無料）

## 2. ネジまるを Mixamo に出す（Tポーズ FBX を作る）
1. Blender を起動 → 上の「Scripting」タブ → 「開く」で `make_models.py` を選ぶ。
2. 冒頭の `TARGET = "all"` を `"nejimaru"` に変えて「Run Script」（▶）。
3. ホーム（または .blend と同じ場所）の `tiltcarry_out/nejimaru_for_mixamo.fbx` ができる。
   コマンドで動かすなら `blender -b -P make_models.py -- nejimaru ./out`。

## 3. Mixamo でリグとアニメを付ける
1. mixamo.com にログイン → 「Upload Character」で `nejimaru_for_mixamo.fbx` をアップロード。
2. 自動リグ：顎・手首・肘・膝・股の位置に印を置く（頭は丸いので顎は頭の下端でよい）。「Next」で完了まで待つ。
3. アニメを探して、次の名前でダウンロードする（形式は FBX Binary、30fps、Pose = T-pose）。
   | ゲームでの名前 | Mixamo で探す語（目安） | 保存名 |
   |---|---|---|
   | idle | Idle | `nejimaru_idle.fbx` |
   | lean_left | Leaning / Sway など左へ傾く系（無ければ Idle を左右反転で代用） | `nejimaru_lean_left.fbx` |
   | lean_right | 同じ系の右向き | `nejimaru_lean_right.fbx` |
   | cheer | Victory / Cheering / Jump For Joy | `nejimaru_cheer.fbx` |
   | panic | Scared / Terrified / Flail | `nejimaru_panic.fbx` |
   - 1つ目の idle だけ Skin = **With Skin**、ほかは **Without Skin**。
   - 全部ループするものを選ぶ。cheer と panic は Loop 向きの短いものでよい。
4. 5 つの FBX を 1 つのフォルダ（例 `mixamo_downloads/`）に入れる。無いものは飛ばして続行する。

## 4. 1つの GLB にまとめる
1. Blender のスクリプトで `TARGET = "merge"`、`MIXAMO_DIR` を上のフォルダにして実行。
   コマンドなら `blender -b -P make_models.py -- merge ./mixamo_downloads ./out`。
2. `tiltcarry_out/nejimaru.glb`（アニメ名は idle / lean_left / lean_right / cheer / panic）ができる。

## 5. 台車・仕掛けの部品も書き出す（任意）
- `TARGET = "koro"` → `koro.glb`（`wheelL` / `wheelR` が別オブジェクト、原点は車輪の中心）
- `TARGET = "parts"` → `parts.glb`。中身は `lane_girder` `lane_lift` `lane_seesaw` `lane_crumble`（フェルトのレーン。上面と側面の画像付き、1.6m で 1 タイル）、`bolt` `goldgear` `spikes` `hammer_head` `checkpoint` `goal_pole`。
- 縫い目つきのフェルト画像は `felt_*.png` として同じフォルダにも出る（ui/felt.js と同じ色）。

## 6. ゲームに入れる
いまのゲームはコード版モデル（models.js）で動いていて、GLB が無くても完成している。差し替える場合：

```js
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
const gltf = await new GLTFLoader().loadAsync('./design/nejimaru.glb');   // gltf.scene / gltf.animations
const cart = models.createCart(THREE, { riderGLTF: gltf });                // 戻り値の形は同じ
```
- `createCart` は `riderGLTF` を受け取ると、ネジまるだけを GLB に置き換え、state（idle / roll / air / cheer / panic）と傾き（tilt）でアニメを混ぜる。`lean_left` / `lean_right` は傾きの大きさで重みを付ける。
- 台車・仕掛けの GLB への差し替えは、同じ名前のオブジェクトを `gltf.scene.getObjectByName()` で取り出して使う（今は未接続。必要なら依頼してほしい）。
- 軽さのため、テクスチャは 512px 以下、材質は共有、1 体 2000 三角形以下を守る（スクリプトの出力は約 1200 三角形）。

## 7. うまくいかない時
- Mixamo の自動リグが失敗する → 腕が体にめり込んでいないか確認。スクリプトは腕を真横に 0.4m 伸ばしてあるので通常は通る。
- アニメの向きがずれる → Mixamo の「In Place」にチェックを付けてダウンロードし直す。
- 色が違う → Mixamo を通すと材質が作り直されることがある。merge で `Nejimaru` の材質をそのまま使うので、色が変なら Blender 上でマテリアルの Base Color を `PALETTE` の値に戻す。
