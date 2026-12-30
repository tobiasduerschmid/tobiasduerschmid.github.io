// Plays a story clip between two exercises (story-films.mjs says which). Its voices are the clock: every picture is drawn live
// for the moment one hears. Whoever wants no motion sees one held picture of every scene, and so does a computer that cannot
// draw them, with saved ones.
import { createFilmClock } from './film-clock.mjs';
import { calledName, lineAt, sceneAt, transcriptOf } from './film-in-words.mjs';
import { createFilmSound } from './film-sound.mjs';
import { createFilmStills } from './film-stills.mjs';
import { enterFullScreen, fullScreenControl, keepAboveFullScreen } from './full-screen.mjs';
import { gentle, setGentle } from './gentle-light.mjs';
import { canBeHeld, createHeldPictures } from './held-pictures.mjs';
import { lendCamera, motionControl, returnView } from './motion.mjs';
import { leadInTheme, makeWayForFilm, musicWanted, prepareTheme, underFilm } from './score.mjs';
import { interviewVoices, soundEnabled, stopVoice } from './sound.mjs';

// Milliseconds without a hand on the mouse or a key until the controls leave the picture alone.
const untilQuiet = 2500;
// Milliseconds that a picture may be late before the sound waits for it, and before somebody reads why.
const patience = 180, explained = 900;
// The film shows its pictures at least so many milliseconds apart. A screen with 120 pictures a second gets 60: always the same time between two of them looks calmer than as many as the graphics card just manages.
const soonest = 10.5;
// A computer that needs so many milliseconds for a picture, on average and for so long, cannot draw the film. Stills serve it better.
const hopeless = 160, convinced = 5000;
const still = () => document.documentElement.classList.contains('still');
// Seconds that an arrow key moves the film: about a sentence. On the slider all four of them do.
const steps = { ArrowLeft: -5, ArrowRight: 5 }, onSlider = { ...steps, ArrowDown: -5, ArrowUp: 5 };
const latePictures = 'Loading the next pictures', lateSound = 'Loading the sound', onlyStills = 'This computer shows stills instead of the moving clip.';

function paragraph(words, { speaker, className = '' } = {}) {
  const made = document.createElement('p');
  made.className = className;
  if (speaker) {
    const name = document.createElement('strong');
    name.textContent = calledName(speaker) + ': ';
    made.append(name);
  }
  made.append(words);
  return made;
}
// A card at the beginning of a scene says when time has passed. Seconds from the beginning of the scene.
const cardStays = [.35, 3.1];
// Milliseconds that the beginning waits for the scenes after the first one.
const calm = 3000;
const minutes = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

/**
 * storyFilm() → play(film, { covered, then }). COVERED waits for a click on Play, which a page needs before it may make
 * a sound, and BEGAN hears of that click. THEN runs once the film is over or skipped, and brings up what follows. It is told whether the film RANOUT by itself, and may return what is
 * to be done once the film is gone, such as placing the focus. The last picture stays beneath it until
 * the promise it returns has settled.
 */
export function storyFilm() {
  const room = document.querySelector('#story-film');
  // A browser can hold a page from before the film together with today's scripts. Then the story goes on without it.
  if (!room) return async (_, { then }) => (await then({ ranOut:false }))?.();
  const [title, screen, spoken, score, effects, cover, stop, slider, clockFace, captions, trouble, text, transcript, caption, card, description] =
    ['title', 'picture', 'sound', 'music', 'effects', 'play', 'pause', 'time', 'clock', 'captions', 'trouble', 'text', 'transcript', 'caption', 'card', 'description'].map(name => room.querySelector('[data-film-' + name + ']'));
  const heard = createFilmClock(spoken), sound = createFilmSound(spoken, score, effects, () => halt());
  // PICTURES is what the student sees. LIVE draws them, unless they are saved ones.
  let film, pictures, live, choosing, opening, following, giveBack, told, said, named, quiet, loop, withMusic, renewed, untold;
  // Whether the student wants the film to go on, and since when it cannot because a picture is missing.
  let wanted = false, late, begins, theme;
  // How the pictures of late have come, and since when they have come too slowly.
  let last, pace, slowSince, shownAt = -Infinity;

  // --- Pictures ----------------------------------------------------------------------------------------------------------
  /** Pictures that this computer draws, or else saved ones. */
  async function choose() {
    letGo();
    const current = film, drawn = still() && !canBeHeld(film) ? undefined
      : await film.live(screen, await lendCamera()).catch(error => void console.warn('The clip shows stills:', error));
    // Meanwhile the film can be over, or motion switched off.
    if (film !== current || drawn && still() && !canBeHeld(film)) return void drawn?.dispose();
    live = drawn;
    pictures = live ? moving() : createFilmStills(screen, film);
    if (!live && !still()) tellStills();
  }
  /** The live pictures as this student wants them: in motion, or one for each scene. */
  const moving = () => still() ? createHeldPictures(screen, live, film) : live;
  function letGo() {
    pictures?.dispose();
    pictures = live = undefined;
  }
  // The cover asks for the first picture and so does the click on Play. Both get the same ones, for two would be in each other's way.
  const choosePictures = () => choosing ??= choose().finally(() => { choosing = undefined; });
  /** Gets a moment on the screen, however long that takes. SIGNAL is given when the student wants another one. */
  async function openAt(time, signal) {
    const over = () => signal.aborted || !film;
    while (!over()) {
      if (!pictures) {
        await choosePictures();
        continue;
      }
      const mine = pictures;
      try {
        await mine.open(time, signal);
        while (!over() && pictures === mine && !mine.show(time)) await new Promise(requestAnimationFrame);
        if (over() || pictures !== mine) continue;
        rest();
        return true;
      } catch (error) {
        if (over()) return false;
        if (error.missing) return cannotLoad();
        recover(error);
      }
    }
    return false;
  }
  /** The picture stands still for a while. What is prepared behind it must not show. */
  function rest() {
    try { pictures?.rest?.(); }
    catch (error) { recover(error); }
  }
  /** A graphics card that was taken away can be had again, once. Everything else ends in stills. */
  function recover(error) {
    if (!error.again || renewed) return useStills(error);
    renewed = true;
    letGo();
  }
  function useStills(error) {
    console.warn('The clip goes on with stills:', error);
    letGo();
    pictures = createFilmStills(screen, film);
    tellStills();
  }

  // --- Messages over the picture ---------------------------------------------------------------------------------------------
  let forgets;
  /** With SECONDS a message goes away by itself. */
  function say(words, seconds) {
    clearTimeout(forgets);
    trouble.textContent = words;
    if (seconds) forgets = setTimeout(() => unsay(words), 1000*seconds);
  }
  /** Says why nothing moves. Behind the cover nobody would read it, so then it waits for the film to begin. */
  function tellStills() {
    untold = !cover.hidden;
    if (!untold) say(onlyStills, 6);
  }
  /** Takes a message back, unless another one has come since. */
  function unsay(words) { if (trouble.textContent === words) trouble.textContent = ''; }

  // --- Playing -------------------------------------------------------------------------------------------------------------
  async function start() {
    if (spoken.ended) return finish();
    const current = film;
    const covered = !cover.hidden;
    cover.hidden = true;
    say('');
    if (untold) tellStills();
    if (!transcript.hidden) read(false);
    wanted = true;
    showState();
    sound.connect({ voices:soundEnabled() || interviewVoices(), music:withMusic });
    // The keys of the film work from here, and no frame stands around the picture.
    if (covered) room.focus({ preventScroll: true });
    sound.reload();
    sound.fetch();
    const allowed = await sound.allow();
    if (!wanted || film !== current) return;
    if (!allowed) return showCover();
    const { time } = sound, first = ready(time), { signal } = opening;
    const [there] = await Promise.all([first, sound.musicReady()]);
    // A pause, seek or skip can win while the sound loads. The next clip
    // owns the screen then, even if these pictures were ready first.
    if (!there || signal.aborted || !wanted || film !== current) return;
    // The film begins calmly. What comes after the first scene should be there, but not at any price.
    if (!time && pictures?.settle) await Promise.race([pictures.settle(signal).catch(() => {}), new Promise(resolve => setTimeout(resolve, calm))]);
    if (!signal.aborted && film === current) run();
  }

  async function ready(time) {
    opening?.abort();
    const { signal } = opening = new AbortController(), explains = setTimeout(() => { if (!signal.aborted) say(latePictures); }, explained);
    try {
      return await openAt(time, signal);
    } finally {
      clearTimeout(explains);
      // Somebody who has asked for another moment since waits for that one.
      if (!signal.aborted) unsay(latePictures);
    }
  }

  function run() {
    if (!film || !wanted) return;
    late = last = pace = slowSince = undefined;
    sound.play().catch(error => {
      if (error.name === 'NotAllowedError') showCover();
    });
    wake();
    loop ??= requestAnimationFrame(follow);
  }
  function halt() {
    wanted = false;
    withoutTheme();
    sound.pause();
    rest();
    showState();
    nameTime(sound.time, sceneAt(film, sound.time));
    wake();
  }
  // Seconds before its turn that the theme of the bridge begins to load.
  const loadsTheme = 40;
  // It can already take over during the last words of a film. Whoever stops the film or goes back in it hears its own music again.
  function withTheme(time) {
    if (withMusic && time >= film.themeBegins-loadsTheme && !theme) prepareTheme();
    if (withMusic && time >= film.themeBegins) theme ??= leadInTheme();
  }
  function withoutTheme() {
    theme?.takeBack();
    theme = undefined;
  }
  const toggle = () => wanted ? halt() : start();

  function follow(stamp) {
    loop = undefined;
    if (!film || !wanted) return;
    // A fast screen does not get every picture it could have.
    if (stamp-shownAt < soonest) { loop = requestAnimationFrame(follow); return; }
    shownAt = stamp;
    const time = heard(stamp);
    // Read all the media clocks together. A slow draw between readings can
    // otherwise look like audio drift and cause a needless seek in the score.
    sound.keepTogether();
    if (!shows(time)) {
      late ??= stamp;
      if (stamp-late > patience && !sound.paused) {
        sound.pause();
        rest();
        ready(sound.time).then(there => { if (there) run(); });
        return;
      }
    } else {
      late = undefined;
      withTheme(time);
      watchPace(stamp);
    }
    showTime(time);
    loop = requestAnimationFrame(follow);
  }
  function watchPace(stamp) {
    if (last) pace = pace ? pace+.1*(stamp-last-pace) : stamp-last;
    last = stamp;
    if (!(pace > hopeless)) slowSince = undefined;
    else if (stamp-(slowSince ??= stamp) > convinced) useStills(new Error(`a picture takes ${Math.round(pace)} ms`));
  }
  function shows(time) {
    if (!pictures) return false;
    try {
      return pictures.show(time);
    } catch (error) {
      recover(error);
      return false;
    }
  }

  function showCover() {
    wanted = false;
    sound.pause();
    cover.hidden = false;
    showState();
    wake();
    cover.focus({ preventScroll: true });
  }
  function cannotLoad() {
    if (!film) return false;
    showCover();
    say('The clip could not be loaded. Try again, or skip it and go on.');
  }

  async function finish() {
    if (!film) return;
    film = undefined;
    wanted = false;
    opening?.abort();
    clearTimeout(quiet);
    sound.pause();
    room.classList.remove('is-quiet', 'is-running');
    room.classList.add('is-over');
    // What follows can give back something to do once the dialog is closed, such as to place the focus.
    let whenGone;
    try {
      // Whether the film ran out or was skipped can matter to what follows.
      whenGone = await following({ ranOut: spoken.ended });
    } finally {
      room.close();
      room.classList.remove('is-over');
      sound.unload();
      letGo();
      returnView();
      if (!theme) giveBack();
      theme = undefined;
      whenGone?.();
    }
  }

  // --- What one reads ------------------------------------------------------------------------------------------------------
  function showState() {
    stop.textContent = wanted ? 'Pause' : 'Play';
    for (const control of [stop, slider, clockFace, captions, wide]) control?.toggleAttribute('hidden', !cover.hidden);
    room.classList.toggle('is-running', wanted);
    room.classList.toggle('is-covered', !cover.hidden);
  }
  function showTime(time) {
    const line = lineAt(film, time), scene = sceneAt(film, time);
    if (line !== said) {
      said = line;
      caption.replaceChildren(...line ? [paragraph(line.words, { speaker: line.speaker })] : []);
      caption.classList.toggle('is-above', Boolean(line?.above));
    }
    const [from, until] = cardStays, shown = time-scene.at;
    if (scene.card && card.textContent !== scene.card) card.textContent = scene.card;
    card.classList.toggle('is-shown', Boolean(scene.card) && shown > from && shown < until);
    // What a scene shows, for those who do not see it. It is said once, as the scene begins.
    if (scene !== told && wanted) {
      told = scene;
      description.textContent = scene.card ? scene.card + '. ' + scene.picture : scene.picture;
    }
    if (document.activeElement !== slider || wanted) slider.value = time;
    const reading = minutes(time);
    if (clockFace.textContent !== reading) clockFace.textContent = reading;
    // While the film plays, a screen reader would read every second aloud, over the voices.
    if (!wanted || scene !== named) nameTime(time, scene);
  }
  function nameTime(time, scene) {
    named = scene;
    const words = minutes(time) + ', ' + scene.title;
    if (slider.getAttribute('aria-valuetext') !== words) slider.setAttribute('aria-valuetext', words);
  }
  const readable = () => transcriptOf(film).flatMap(scene => {
    const heading = document.createElement('h3');
    heading.textContent = scene.title + ' (' + scene.time + ')';
    heading.tabIndex = -1;
    return [heading, paragraph(scene.card ? scene.card + '. ' + scene.picture : scene.picture, { className: 'film-seen' }), ...scene.lines.map(({ speaker, words }) => paragraph(words, { speaker }))];
  });
  function read(open) {
    transcript.hidden = !open;
    // The text lies over the cover, so nothing under it may take the focus.
    cover.inert = open;
    text.setAttribute('aria-expanded', String(open));
    if (open) {
      halt();
      // The text opens at the scene on the screen.
      const heading = transcript.querySelectorAll('h3')[film.scenes.indexOf(sceneAt(film, sound.time))];
      heading.focus({ preventScroll: true });
      heading.scrollIntoView();
    }
  }

  function wake() {
    room.classList.remove('is-quiet');
    clearTimeout(quiet);
    if (wanted) quiet = setTimeout(() => room.classList.add('is-quiet'), untilQuiet);
  }
  // The first touch only brings the controls back. The click that it ends in must not press the button that appears under the finger.
  let mouse = false, onlyWakes = false;
  room.addEventListener('pointerdown', ({ pointerType }) => {
    mouse = pointerType === 'mouse';
    onlyWakes = !mouse && room.classList.contains('is-quiet');
  }, true);
  room.addEventListener('click', event => {
    if (!onlyWakes) return;
    onlyWakes = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  room.addEventListener('keydown', () => { onlyWakes = false; }, true);
  for (const event of ['pointermove', 'pointerdown', 'keydown']) room.addEventListener(event, wake);

  // Escape must not cost anybody the film: it closes the text or stops the film, and Skip ends it.
  function escape() {
    if (transcript.hidden) return halt();
    read(false);
    text.focus();
  }

  cover.onclick = () => {
    begins?.();
    void enterFullScreen();
    start();
  };
  stop.onclick = toggle;
  // As in other players. A finger on the picture asks for the controls instead.
  screen.onclick = () => { if (mouse && cover.hidden) toggle(); };
  text.onclick = () => read(transcript.hidden);
  const skip = room.querySelector('[data-film-skip]');
  skip.onclick = finish;
  spoken.onended = () => { if (wanted) finish(); };
  // The connection is slower than the sound. The picture waits with it, and the student reads why.
  let sayLate;
  spoken.addEventListener('waiting', () => {
    clearTimeout(sayLate);
    sayLate = setTimeout(() => { if (wanted) say(lateSound); }, explained);
  });
  for (const event of ['playing', 'pause']) spoken.addEventListener(event, () => {
    clearTimeout(sayLate);
    unsay(lateSound);
  });
  captions.onclick = () => {
    caption.hidden = !caption.hidden;
    captions.setAttribute('aria-pressed', String(!caption.hidden));
  };
  spoken.onerror = cannotLoad;
  slider.oninput = async () => {
    const time = Number(slider.value);
    sound.pause();
    withoutTheme();
    sound.time = time;
    heard(performance.now());
    showTime(time);
    if (await ready(time)) run();
  };
  // Motion can be switched off and on in the middle of the film.
  const motion = room.querySelector('[data-reduce-motion]');
  motionControl(motion);
  // The hard blinks of a star can be made gentle, before the film and in the middle of it. A page from before this button goes on without it.
  const wide = room.querySelector('[data-film-wide]'), flicker = room.querySelector('[data-film-flicker]');
  if (wide) fullScreenControl(wide);
  if (flicker) flicker.onclick = async () => {
    setGentle(!gentle());
    flicker.setAttribute('aria-pressed', String(gentle()));
    if (film && pictures && !wanted) await ready(cover.hidden ? sound.time : film.cover ?? 0);
  };
  let stood = still();
  new MutationObserver(async () => {
    if (stood === still()) return;
    stood = still();
    if (!film || !pictures) return;
    sound.pause();
    if (live && canBeHeld(film)) pictures = moving();
    else letGo();
    if (await ready(cover.hidden ? sound.time : film.cover ?? 0)) run();
  }).observe(document.documentElement, { attributeFilter: ['class'] });
  // Browsers close a dialog on the second Escape in a row, whatever its cancel event says. They leave it alone if the
  // key itself is taken.
  room.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) escape();
    } else if (event.key === ' ' && event.target === room && cover.hidden) {
      event.preventDefault();
      toggle();
    } else if (!event.altKey && !event.ctrlKey && !event.metaKey) {
      const time = timeByKey(event);
      if (time === undefined) return;
      event.preventDefault();
      slider.value = time;
      slider.oninput();
    }
  });
  /** Where a key leads in the film, if anywhere. The very end would leave the film at once, so End leads to the last scene. */
  function timeByKey({ key, target }) {
    if (target === slider && key === 'End') return film.scenes.at(-1).at;
    const step = target === slider ? onSlider[key] : cover.hidden && transcript.hidden ? steps[key] : undefined;
    return step && Number(slider.value)+step;
  }
  // The back gesture of a phone arrives without a key.
  room.oncancel = event => {
    if (!event.cancelable) return;
    event.preventDefault();
    escape();
  };
  // When the browser no longer lets the page refuse, it closes the dialog by itself. On the way to full screen it opens again at once.
  room.addEventListener('close', () => { if (!room.open) finish(); });
  keepAboveFullScreen(room);
  document.addEventListener('visibilitychange', () => { if (document.hidden && film) halt(); });

  return (next, { covered = false, began, then }) => {
    stopVoice();
    film = next;
    begins = began;
    const { called = 'clip' } = film;
    cover.textContent = 'Play '+called;
    skip.textContent = 'Skip '+called;
    slider.setAttribute('aria-label', 'Time in the '+called);
    following = then;
    told = said = named = late = renewed = untold = undefined;
    withMusic = musicWanted();
    giveBack = film.music ? makeWayForFilm() : underFilm();
    title.textContent = film.title;
    // On an upright phone the title page shows a narrow piece of its picture. A film can say how far that lies beside the middle.
    room.style.setProperty('--film-poster', film.poster ? `url("${film.poster}")` : 'none');
    room.style.setProperty('--cover-shift', film.coverShift ?? '0%');
    // A page from before the title page has only the button.
    for (const part of ['name', 'after', 'about']) room.querySelector('[data-film-' + part + ']')?.replaceChildren(film[part] ?? (part === 'name' ? film.title : ''));
    if (flicker) flicker.hidden = !film.gentle;
    caption.replaceChildren();
    description.textContent = '';
    say('');
    sound.load(film);
    slider.max = film.length;
    slider.value = 0;
    clockFace.textContent = '';
    transcript.replaceChildren(...readable());
    read(false);
    room.showModal();
    if (covered || still()) {
      showCover();
      // A film that begins in the dark says which of its pictures stands behind the cover.
      ready(film.cover ?? 0).then(there => {
        if (!there) return;
        showTime(0);
        sound.fetch();
        // Behind the cover there is time for what would stop the film later.
        pictures?.settle?.(opening.signal).catch(() => {});
      });
    } else {
      cover.hidden = true;
      // The browser would give the focus to the first button, where Space opens the audio settings instead of stopping the film.
      room.focus({ preventScroll: true });
      void enterFullScreen();
      start();
    }
  };
}
