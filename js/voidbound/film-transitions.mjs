import { storyFilm } from './story-film.mjs';
import { passageFilm, storyFilms } from './story-films.mjs';
import { arriveFromFilm } from './motion.mjs';
import { chooseMusic, musicWanted, playTheme, interviewMusic } from './score.mjs';
import { enableVoices } from './sound.mjs';
import { closePanel } from './console.mjs';
import { currentMission } from './bridge-story.mjs';
import { BRIDGE } from './bridge-view.mjs';
import { openBridge } from './bridge-opening.mjs';
import { showPlace } from './voyage-address.mjs';

// The opening is a film as well, but no clip after an exercise.
export const clipNamed = name => name !== 'opening' && Object.hasOwn(storyFilms, name ?? '');

// Direct visits, post-exercise scenes, replays and the full reel share one player.
export function createFilmTransitions({ flow, bridge }) {
  const playFilm = storyFilm();

  let introHasMusic;
  const playIntro = () => playFilm(storyFilms.opening, {
    covered: true,
    // This click also allows the voices and the music of the bridge.
    began() {
      enableVoices(true);
      introHasMusic = musicWanted();
      chooseMusic();
    },
    then({ ranOut }) {
      arriveFromFilm('your-watch');
      showPlace(BRIDGE, { step: true });
      // Whoever has seen the film to its end has just heard the order.
      bridge.update(!ranOut);
      openBridge(ranOut);
      // Whoever skips the film before it has begun has not asked for any sound.
      if (introHasMusic) playTheme();
      introHasMusic = undefined;
      return () => bridge.focusTitle({ preventScroll: true });
    },
  });

  function replayIntro() {
    closePanel();
    playIntro();
  }

  /** `?clip=all`: the opening and every story clip in the order of the voyage, one after the other. Then the bridge. */
  function screenEveryFilm([id, ...rest] = Object.keys(storyFilms), covered = true) {
    playFilm(storyFilms[id], {
      covered,
      // The first click also allows the voices of the bridge that follows the last film.
      began() { if (covered) enableVoices(true); },
      then() {
        if (rest.length) return () => screenEveryFilm(rest, false);
        showPlace(BRIDGE, { step: true });
        bridge.returnToBridge();
        return () => bridge.focusTitle({ preventScroll: true });
      },
    });
  }

  // A story film leads straight into the exercise after it, which comes up out of the film's last, dark picture. The
  // bridge stands behind both, for whoever goes back to it.
  function screenFilm(id, covered) {
    let begun = !covered;
    playFilm(storyFilms[id], {
      covered,
      began() { begun = true; },
      async then({ ranOut }) {
        // After the first clip the window of the bridge shows the probe arrive at the star.
        if (id === 'dead-air') {
          arrive(ranOut, begun);
          return () => bridge.focusTitle();
        }
        // Whoever has finished the whole voyage only came to see the film again.
        if (!currentMission(flow)) {
          bridge.returnToBridge();
          return () => bridge.focusTitle();
        }
        showPlace({ mission: flow.content().id }, { step: true });
        closePanel();
        bridge.update(false);
        const room = document.querySelector('#exercise-room');
        room.classList.add('from-film');
        await flow.open();
        const rises = room.getAnimations().filter(({ animationName }) => animationName === 'out-of-the-dark');
        await Promise.allSettled(rises.map(({ finished }) => finished));
        room.classList.remove('from-film');
      },
    });
  }

  // After the clip the window shows the probe arrive at the star, and then the next mission comes up.
  function arrive(ranOut, begun) {
    arriveFromFilm('before-dawn', true);
    // Whoever opened the clip by its address has not heard the theme of the bridge yet.
    if (begun) interviewMusic();
    showPlace(BRIDGE, { step: true });
    // Whoever speaks on the bridge waits until one sees them.
    bridge.returnToBridge(false);
    openBridge(ranOut, { arrival:!document.documentElement.classList.contains('still'), then:() => bridge.update(true) });
  }

  /** Plays these scenes one after the other. Then the film after exercise FILM begins, or else the bridge returns. */
  function screenPassages([name, ...rest], film) {
    playFilm(passageFilm(name), {
      then() {
        if (rest.length) return () => screenPassages(rest, film);
        if (film) {
          showPlace({ clip: film });
          return () => screenFilm(film, false);
        }
        bridge.returnToBridge();
        return () => bridge.focusTitle();
      },
    });
  }

  return { playIntro, replayIntro, screenEveryFilm, screenFilm, screenPassages };
}
