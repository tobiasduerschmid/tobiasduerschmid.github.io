import {ease, lottery, pickPane} from './runs.mjs';

const SITTING = 110;
/** Raindrops that hit the glass, sit and slowly dry. */
export function sittingDrops(time, drop) {
  for (let slot = 0; slot < SITTING; slot++) {
    const pace = 9 + 8 * lottery(slot, -2)();
    const clock = time - .4 - pace * slot / SITTING;
    if (clock < 0) continue;
    const life = Math.floor(clock / pace);
    const since = clock - life * pace;
    const draw = lottery(slot + 500, life);
    const pane = pickPane(draw);
    const radius = draw(1.6, 3.4) * (draw() < .15 ? 1.5 : 1);
    const size = radius * Math.min(1, since * 9) * (1 - ease((since - pace * .55) / (pace * .45)));
    if (size > .3) drop(draw(pane.left, pane.right), draw(pane.top, pane.bottom), size, size * draw(1, 1.25), 1, draw());
  }
}

const FALLING = 340;
const SLANT = -.13;        // the wind that carries the clouds to the left
/** Rain in the air behind the glass: three distances, the nearest longest and fastest. */
export function fallingRain(time, streak) {
  for (let slot = 0; slot < FALLING; slot++) {
    const near = (slot % 3) / 2;
    const length = 18 + 44 * near + slot % 13;
    const speed = 820 + 780 * near + 7 * (slot % 29);
    const travel = 1240 + 400;
    const fallen = slot * 397 % travel + speed * time;
    const draw = lottery(slot + 900, Math.floor(fallen / travel));
    const y = fallen % travel - 200;
    streak(draw(600, 3680) + (y - 620) * SLANT, y, .62 + .4 * near, length / 2, (.5 + .5 * draw()) * Math.min(1, time / 1.5), SLANT);
  }
}
