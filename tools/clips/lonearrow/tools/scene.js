// The card's scene, 760 x 220, as the itch lab draws it (dusk, dithered
// sky, halos), rebuilt from the still public/img/lonearrow/scene.png: every
// piece placed where the still has it. FAR is the far trees' row.
const { canvasOf, sky, ground, farTrees, nearTree, blit, at, trail, flock, maps, GAME_GROUND } = window.LAB;
export const W = 760, H = 220, G = 206;
export let FAR = [[2, 28], [3, 93], [4, 152], [5, 205], [6, 275], [1, 339], [2, 397], [3, 449], [4, 518], [5, 581], [6, 638], [1, 689], [2, 757]];
export function setFar(row) { FAR = row; }
// the shot: a parabola with its top at (APEX_X, APEX_Y), as the banner's
export const APEX_X = 374, APEX_Y = 116, A = Math.tan(15 * Math.PI / 180) / (2 * 62);
export const f = x => APEX_Y + A * (x - APEX_X) ** 2;
export function scene(pics, s, opt = {}) {
  const buf = canvasOf(W, H), m = maps(s, false), dy = G - GAME_GROUND;
  sky(buf, G, pics, s, false);
  blit(buf, pics['cloud-far-2'], 470, 70, m.cloud);
  blit(buf, pics['cloud-far-4'], 80, 96, m.cloud);
  blit(buf, pics['cloud-far-1'], 340, 120, m.cloud);
  blit(buf, pics['cloud-near-1'], -40, -10, m.cloud);
  blit(buf, pics['cloud-near-3'], 500, -26, m.cloud);
  farTrees(buf, G, pics, m, false, s, FAR);
  nearTree(buf, G, pics, m, 2, 118);
  nearTree(buf, G, pics, m, 1, 602);
  const rock = pics['rock-wall-3'];
  at(buf, rock, 374, rock.gy + dy, m.rock);
  ground(buf, G, m);
  at(buf, pics['bow-light-50'], 148, 102, m.bow);
  at(buf, pics['bow-normal-50'], 530, 128, m.bow);
  at(buf, pics['bow-normal-30'], 596, 96, m.bow);
  trail(buf, pics, m, f, 320, 428, 9);
  at(buf, pics['arrow-15'], 458, Math.round(f(458)), m.bow);
  flock(buf, pics, m, 552, 34);
  at(buf, pics['hero-normal-thin'], 268, 168, m.hero);
  return buf;
}
