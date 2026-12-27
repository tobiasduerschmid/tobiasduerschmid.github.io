// The film for those who want no motion: the painters of the moving pictures draw one moment of every scene, and it stands
// until the next scene begins, or the next person is introduced. So these pictures always show the film as it is. Saved ones (film-stills.mjs) are only for
// computers that cannot draw it.
import { sceneAt } from './film-in-words.mjs';

/** Whether a film says for each of its scenes which moment stands for it. */
export const canBeHeld = film => film.scenes.every(({ held }) => held !== undefined);

/** Works like the LIVE pictures that it draws with: open(time) gets a moment ready, show(time) puts it on the screen. */
export function createHeldPictures(host, live, film) {
  // Where a scene introduces one person after another, each of them has a picture.
  const momentOf = time => {
    const { held, introduces } = sceneAt(film, time);
    return introduces?.findLast(({ at }) => at <= time)?.held ?? held;
  };
  // The picture has as many points as the room it had when it was drawn.
  const roomNow = () => host.clientWidth + ' ' + host.clientHeight;
  let shown, room;
  const stands = moment => moment === shown && room === roomNow();
  return {
    // What stands on the screen already is not made ready again, or one would see that.
    open: async (time, signal) => { if (!stands(momentOf(time))) await live.open(momentOf(time), signal); },
    show(time) {
      const moment = momentOf(time);
      if (stands(moment)) return true;
      if (!live.show(moment)) return false;
      // The next scenes are made ready behind it.
      live.rest();
      shown = moment;
      room = roomNow();
      return true;
    },
    dispose: live.dispose,
  };
}
