// design/courses_ura.js — 裏ステージ（v4）。u1＝森の夜と霧、u2＝嵐の海（u3＝高山の夜は courses_u3.js）。
// courses.js が makeUra() を呼んで COURSES_URA に連結する。どれも { ura:true, needGold:5 }。
// 床を通常コースの約半分にし、ギミックを重ねた「詰め込み」部品（modules.js の hbelt〜currentBuoy）だけで作る。
//   hbelt=ベルト＋ハンマー / hcrumble=崩れる足場＋ハンマー / hspring=ハンマー越しのバネ / scrumble=シーソー→崩れる足場
//   liftHammer=リフトの先にハンマー / fanBelt=送風口の先がベルト / shuttleCrumble=シャトル→崩れる足場 / shuttleBuoy=シャトル→浮き台
//   buoyHammer=浮き台の上にハンマー / currentBuoy=向かい潮の浮き台
//   u4（空）：bounceUp=雲のトランポリン / hbounce=ハンマー越しの雲 / ferryHop・ferryDiag・ferryCrumble=自動往復足場
import { buildCourse } from './modules.js?v=20261211d';

export function makeUra() {
  const u1 = buildCourse('u1', '夜霧の時計塔', [
    ['hbelt'], ['scrumble'], ['hspring'], ['hcrumble'], ['zig', { risers: ['lift', 'spring', 'wind', 'lift'] }], ['fanBelt'], ['liftHammer'], ['coaster', {}], ['hbelt'], ['hspring'], ['hcrumble'], ['liftHammer'],
  ], { theme: 'forest_night', world: 1, goldAt: 6, par: { gold: 150, silver: 230 }, extra: { ura: true, needGold: 5 } });
  const u2 = buildCourse('u2', '嵐の航路', [
    ['shuttleCrumble'], ['buoyHammer'], ['hcrumble'], ['zig', { risers: ['lift', 'spring', 'bubble', 'lift'] }], ['currentBuoy'], ['hspring'], ['shuttleBuoy'], ['coaster', { legs: 1, waves: 3, amp: 4 }], ['hbelt'], ['currentBuoy', { n: 4 }], ['liftHammer'], ['shuttleCrumble', { span: 8 }],
  ], { theme: 'sea_storm', world: 2, goldAt: 5, par: { gold: 150, silver: 230 }, extra: { ura: true, needGold: 5 } });
  // u4：空の裏「星の雲海」（夜の空）。雲のトランポリンと自動往復足場を中心に、ハンマー・崩れる足場・ベルトを重ねた詰め込み
  const u4 = buildCourse('u4', '星の雲海', [
    ['bounceUp'], ['ferryHop'], ['hbounce'], ['zig', { risers: ['lift', 'spring', 'wind', 'lift'] }], ['hcrumble'], ['bounceUp', { h: 4.4 }], ['ferryCrumble'], ['coaster', {}], ['hbelt'], ['liftHammer'], ['hbounce'], ['ferryDiag', { span: 8, rise: 3 }],
  ], { theme: 'sky_night', world: 4, goldAt: 6, par: { gold: 150, silver: 230 }, extra: { ura: true, needGold: 5 } });
  return [u1, u2, u4];
}
