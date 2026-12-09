/**
 * The control bar of the guided tour's panel (`_includes/architecture-studio-tour.html`), the narration players' bar
 * (css/narration-control-bar.css): the position line with a segment per step, the main button, Back 5 seconds and
 * Forward 5 seconds, the time, and the mute button when the script names a recording. Previous step, Replay step,
 * Steps, Transcript and Speed sit in the same bar and stay editor-tour.mjs's.
 *
 * Its positions are the player's timeline (tour-player.mjs): milliseconds at speed 1, the student's turns taking none.
 * - The back and forward buttons, and ArrowLeft / ArrowRight while focus is in the panel (not in a field, a list box or
 *   a slider other than the position line), skip 5 seconds, as the narration players do (player.skip). In the
 *   student's turn the arrow keys do nothing, so no key press leaves the turn; the buttons still do.
 * - The position line seeks when it is let go (change), and shows the time it is dragged to meanwhile. Its keys each
 *   make one seek: ArrowLeft / ArrowDown and ArrowRight / ArrowUp skip 5 seconds, PageDown / PageUp 30 seconds, Home
 *   and End go to the tour's start and end. It is disabled before Start.
 * - While the tour plays, the time and the line follow it four times a second; a focused position line keeps its value
 *   and spoken value until the tour is paused or sought, so a screen reader does not read it out every second.
 * - Every move goes through `guard(move)`, which may ask the student first (editor-tour.mjs).
 */

/** How far back and forward a skip goes: the narration players' 5 seconds (js/narration-player-controls.js). */
export const skipMs = 5000;
const tickMs = 250;

/** `ms` as m:ss, as the narration players write it. */
export function clockTime(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** A long skip, PageUp / PageDown on the position line. */
const pageMs = 30000;

/**
 * The move a keydown in the panel asks for: { skip: ms } or { to: 'start' | 'end' }, or null. In the panel ArrowLeft
 * and ArrowRight skip; fields, list boxes and other sliders keep their keys. On the position line `seek` its own keys
 * each make one move, as on the narration players'.
 */
export function keyMove(event, seek) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.target === seek) {
    const moves = {
      ArrowLeft: { skip: -skipMs }, ArrowDown: { skip: -skipMs }, ArrowRight: { skip: skipMs }, ArrowUp: { skip: skipMs },
      PageDown: { skip: -pageMs }, PageUp: { skip: pageMs }, Home: { to: 'start' }, End: { to: 'end' },
    };
    return moves[event.key] ?? null;
  }
  if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return null;
  return { ArrowLeft: { skip: -skipMs }, ArrowRight: { skip: skipMs } }[event.key] ?? null;
}

/**
 * Wire the bar of `panel` to `player`. `sound` is the tour's sound (editor-tour-sound.mjs) or null; `onSound()` is
 * called when the student mutes or unmutes it; `guard(move)` runs a move of the tour's, perhaps after a question. Returns { render(state, mainName) }, called whenever the player's state
 * changes, with the main button's name.
 */
export function mountTourBar({ panel, player, sound, onSound, guard = move => move() }) {
  const window = panel.ownerDocument.defaultView;
  const find = name => panel.querySelector(`[data-studio-tour-${name}]`);
  const mainButton = find('play');
  const mainName = find('play-name');
  const seek = find('seek');
  const segments = find('segments');
  const time = find('time');
  const mute = find('sound');
  const skips = [...panel.querySelectorAll('[data-studio-tour-skip]')];
  let scrubbing = false;
  let ticking = 0;

  /**
   * The time, the position line and its segments, at the tour's position (or where the line is being dragged). On a
   * tick while the line has focus, its value and spoken value stay as they were.
   */
  function renderTime({ tick = false } = {}) {
    const { steps, total } = player.timeline();
    const position = scrubbing ? Number(seek.value) * 1000 : player.position();
    const text = `${clockTime(position)} / ${clockTime(total)}`;
    if (time.textContent !== text) time.textContent = text;
    if (!(tick && panel.ownerDocument.activeElement === seek)) {
      seek.max = String(total / 1000);
      if (!scrubbing) seek.value = String(position / 1000);
      seek.setAttribute('aria-valuetext', `${clockTime(position)} of ${clockTime(total)}`);
    }
    if (segments.children.length !== steps.length) {
      segments.replaceChildren(...steps.map(() => panel.ownerDocument.createElement('span')));
    }
    steps.forEach((step, index) => {
      const segment = segments.children[index];
      const length = step.end - step.start;
      const done = Math.min(1, Math.max(0, (position - step.start) / (length || 1)));
      segment.style.flexGrow = String(length);
      segment.style.setProperty('--segment-progress', `${done * 100}%`);
    });
  }

  function keepTicking(playing) {
    if (playing && !ticking) ticking = window.setInterval(() => renderTime({ tick: true }), tickMs);
    if (!playing && ticking) {
      window.clearInterval(ticking);
      ticking = 0;
    }
  }

  // A seek within the same cue changes no state the player reports, so the time is shown again once it is made (or
  // the question before it is answered no).
  const move = action => Promise.resolve(guard(action)).then(() => renderTime());
  const skip = ms => move(() => player.skip(ms));
  skips.forEach(button => button.addEventListener('click', () => skip(Math.sign(Number(button.dataset.studioTourSkip)) * skipMs)));
  // While the line is dragged the time shows where it is; letting go seeks there. A drag that ends without a change
  // (let go where it began) shows the tour's position again.
  seek.addEventListener('input', () => {
    scrubbing = true;
    renderTime();
  });
  seek.addEventListener('change', () => {
    const to = Number(seek.value) * 1000;
    move(() => player.seek(to)).then(() => { scrubbing = false; renderTime(); });
  });
  const dragEnded = () => window.setTimeout(() => {
    if (!scrubbing || panel.ownerDocument.activeElement === seek && seek.matches(':active')) return;
    scrubbing = false;
    renderTime();
  }, 0);
  seek.addEventListener('pointerup', dragEnded);
  seek.addEventListener('pointercancel', dragEnded);
  seek.addEventListener('blur', dragEnded);
  seek.addEventListener('focus', () => renderTime());
  panel.addEventListener('keydown', event => {
    const wanted = keyMove(event, seek);
    if (!wanted) return;
    const { status } = player.state();
    // Before Start nothing seeks; in the student's turn no key leaves it, not even the position line's own keys.
    if (status === 'ready' || status === 'your-turn' || status === 'finished') {
      if (event.target === seek) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (wanted.skip) skip(wanted.skip);
    else move(() => player.seek(wanted.to === 'start' ? 0 : player.timeline().total));
  });

  if (sound) {
    mute.hidden = false;
    mute.addEventListener('click', () => {
      const muted = !mute.classList.contains('is-muted');
      const label = muted ? 'Unmute narration' : 'Mute narration';
      mute.classList.toggle('is-muted', muted);
      mute.setAttribute('aria-label', label);
      mute.title = label;
      sound.setOn(!muted);
      onSound();
    });
  }

  return {
    render(state, name) {
      const started = state.status !== 'ready';
      if (mainName.textContent !== name) mainName.textContent = name;
      // Play and Pause are the round icon button; the other names (Start tour, Continue, Start again) show their words.
      // Continue is also the name while the cue that opens a turn plays, so the shape follows the name.
      mainButton.classList.toggle('is-playing', name === 'Pause');
      mainButton.classList.toggle('has-shown-name', name !== 'Play' && name !== 'Pause');
      skips.forEach(button => { button.hidden = !started; });
      seek.disabled = !started;
      // While the tour plays, a new subtitle or cue is no reason to read the position line's value out again.
      renderTime({ tick: state.status === 'playing' });
      keepTicking(state.status === 'playing');
    },
  };
}
