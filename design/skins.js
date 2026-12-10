// design/skins.js — 車とネジまるの見た目（スキン）。ゲーム本体（main.js）の SKINS と同じ値。
// colors：null＝現行の色。{body 荷台と車体, cream 文字盤など, rim 車輪の縁・金具, head ネジまるの頭, belly ネジまるのおなか}（0xRRGGBB）
export const SKINS = [
  { id: 'default', name: 'ふつう', price: 0, colors: null },
  { id: 'peach', name: '桃色フェルト', price: 60, colors: { body: 0xf2a7b5, cream: 0xf3ead2, rim: 0xf08aa0, head: 0xf2a7b5, belly: 0xffffff } },
  { id: 'leaf', name: '若草フェルト', price: 100, colors: { body: 0xb9e07c, cream: 0xfff6dc, rim: 0x7fbf55, head: 0xeaf6bc, belly: 0x93cf66 } },
  { id: 'night', name: '夜空フェルト', price: 160, colors: { body: 0x34437f, cream: 0xf6e9a8, rim: 0x9fb0f0, head: 0x4a5aa8, belly: 0x232d63 } },
  { id: 'gold', name: '金のゼンマイ', price: 250, colors: { body: 0xe9b93c, cream: 0xfff2c4, rim: 0xffd966, head: 0xf6d052, belly: 0xd9a020 } },
];
export const getSkin = (id) => SKINS.find((s) => s.id === id) || SKINS[0];
