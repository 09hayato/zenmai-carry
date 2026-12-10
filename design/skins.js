// design/skins.js — 車とネジまるの見た目（スキン）。ゲーム本体（main.js）の SKINS と同じ値。
// colors：null＝現行の色。{body 荷台と車体, cream 文字盤など, rim 車輪の縁・金具, head ネジまるの頭, belly ネジまるのおなか}（0xRRGGBB）
export const SKINS = [
  { id: 'default', name: 'ふつう', price: 0, colors: null },
  { id: 'peach', name: '桃色フェルト', price: 60, colors: { body: 0xf2a7b5, cream: 0xf3ead2, rim: 0xf08aa0, head: 0xf2a7b5, belly: 0xffffff } },
];
export const getSkin = (id) => SKINS.find((s) => s.id === id) || SKINS[0];
