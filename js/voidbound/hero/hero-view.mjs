/**
 * The student in a conversation with the crew: the hero they made in the SE Gym, in a small framed picture, as the
 * self-view of a video call. It looks at the crew member who speaks, and while the student's own line is said, its mouth
 * follows the recording and the frame lights up. Who has a picture at all is own-person.mjs; the look and the place are
 * css/voidbound-hero.css.
 *
 * createHeroView({ student, crew }) → { root, dispose() }
 * - `student`, `crew`: the audio elements of the student's lines and of the crew's (board-crew-voice.mjs).
 * - `root`: the picture, hidden until a hero is drawn in it, and for good where none is to be shown or loads.
 * It is decoration beside the words, which name whoever speaks. Under reduced motion or the game's still setting it is a
 * still, though the frame lights up all the same.
 */
import { element } from '../board-dom.mjs';
import { createActing } from './acting.mjs';
import { loudnessOf } from './loudness.mjs';
import { mayBeOwnPerson, ownPerson } from './own-person.mjs';

const site = path => new URL('../../../' + path, import.meta.url).href;
// In the hero's own units: the middle of the face, where the collar's lapels end, and how high a picture can and has to reach.
const MIDDLE = 400;
const COLLAR = 288;
const HIGHEST = 40;
const LOWEST = 80;

const isStill = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const sounds = audio => !audio.paused && !audio.ended;

// The one hero of the page, drawn at the first conversation: `{ svg, motion }`, or null. It moves from talk to talk.
let portrait;
async function drawHero() {
  await import('../../song-video/student-avatar.js');
  const artwork = { avatarScript: site('js/se-gym-hero-avatar.js'), avatarTemplate: site('assets/se-gym-hero-template.svg') };
  return window.SongStudentAvatar.createPortrait(artwork, ownPerson);
}
/** Without its picture a conversation is as it always was; the next one tries again. */
const heroOnce = () => (portrait ??= drawHero().catch(() => { portrait = undefined; return null; }));

/** Head and shoulders as large as the hero's hair or headwear lets them be. The picture has to be on the page. */
function fitPicture(svg) {
  const head = svg.querySelector('[data-hero-head-assembly]').getBoundingClientRect();
  const top = new DOMPoint(head.left, head.top).matrixTransform(svg.getScreenCTM().inverse()).y - 6;
  const size = COLLAR - Math.min(LOWEST, Math.max(HIGHEST, top));
  svg.setAttribute('viewBox', [MIDDLE - size / 2, COLLAR - size, size, size].join(' '));
}

/** `() → 0 … 1`, how loud the line is that `audio` says now, or null while it says none. */
function followVoice(audio, signal) {
  let level = () => 0;
  audio.addEventListener('playing', async () => {
    const line = audio.currentSrc;
    level = () => 0;
    // A recording that cannot be read is still heard: the frame shows who speaks, the mouth stays nearly shut.
    const heard = await loudnessOf(line).catch(() => null);
    if (heard && audio.currentSrc === line) level = heard;
  }, { signal });
  return () => (sounds(audio) ? level(audio.currentTime) : null);
}

export function createHeroView({ student, crew }) {
  const root = element('div', '', 'hero-view');
  root.hidden = true;
  const mounted = new AbortController();
  const { signal } = mounted;
  if (!mayBeOwnPerson()) return { root, dispose() {} };
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'You, as your SE Gym hero');

  const levelNow = followVoice(student, signal);
  for (const event of ['playing', 'pause', 'ended', 'emptied']) {
    student.addEventListener(event, () => root.classList.toggle('is-speaking', sounds(student)), { signal });
  }

  function animate(motion) {
    const act = createActing();
    let request = 0;
    let before;
    const draw = now => {
      const elapsed = Math.min(.1, (now - (before ?? now)) / 1000);
      before = now;
      const still = isStill();
      motion(now / 1000, still ? {} : act(elapsed, { level: levelNow(), crewSpeaks: sounds(crew) }), still);
      request = requestAnimationFrame(draw);
    };
    const inSight = new IntersectionObserver(([{ isIntersecting }]) => {
      cancelAnimationFrame(request);
      before = undefined;
      if (isIntersecting) request = requestAnimationFrame(draw);
    });
    inSight.observe(root);
    signal.addEventListener('abort', () => { inSight.disconnect(); cancelAnimationFrame(request); }, { once: true });
  }

  heroOnce().then(hero => {
    if (!hero || signal.aborted) return;
    root.replaceChildren(hero.svg);
    root.hidden = false;
    fitPicture(hero.svg);
    animate(hero.motion);
  });
  return { root, dispose: () => mounted.abort() };
}
