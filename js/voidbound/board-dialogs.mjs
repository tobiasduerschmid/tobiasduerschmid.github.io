/** Conversations replace Kite's column. Pictures and records cover the terminal and instruments. */
import { button, element } from './board-dom.mjs';
import { createCrewVoice } from './board-crew-voice.mjs';
import { kiteSpeedOf } from './kite-speed.mjs';

export function mountBoardDialogs(root, { kiteColumn, portrait, stage, bottom, cover, record, changeRecord, signal }) {
  /** Kite's words, after an act changed them: the reply his act shows, else his stop's words. */
  function focusKite() {
    const reply = [...kiteColumn.querySelectorAll('.board-play-lines')].find(lines => lines.getClientRects().length && lines.textContent.trim());
    const target = reply ?? kiteColumn.querySelector('.board-kite-say:not([hidden])');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    // His column keeps its scroll: the act's keys stay where the act put them in view.
    target.focus({ preventScroll: true });
  }

  const crew = crewDock(root, portrait, { narrow: stage.narrow, focusKite });
  const picture = stageCover(root, cover, covered => {
    stage.setCovered(covered);
    bottom.inert = covered;
  });
  // The crew's voices, as loud, as fast and as silent as the student chose for Kite's.
  const crewVoice = createCrewVoice({ on: () => record().voice !== false, speed: () => kiteSpeedOf(record()), signal });
  hearStudent(root, kiteColumn, { crewVoice, signal });
  const changeVoices = mutate => {
    changeRecord(mutate);
    if (record().voice === false) {
      crewVoice.hush();
      crewVoice.stop();
    }
    else crewVoice.retime();
  };
  return {
    crew, crewVoice, cover: picture, focusKite, changeVoices,
    dispose() {
      crew.unmount();
      picture.hide({ focus: false });
    },
  };
}

function crewDock(root, portrait, { narrow, focusKite }) {
  // A conversation, in the place of Kite's column, which waits out of sight: `render(container)` returns its dispose.
  let endTalk = null;
  const crewApi = {
    mount(render) {
      crewApi.unmount();
      portrait.hidden = false;
      root.dataset.talking = 'true';
      endTalk = render(portrait) ?? (() => {});
      if (narrow.matches) portrait.scrollIntoView({ block: 'start' });
      return () => crewApi.unmount();
    },
    unmount() {
      if (!endTalk) return;
      // A conversation that held the student's focus gives it back to Kite's words as it closes.
      const held = portrait.contains(document.activeElement) || document.activeElement === document.body;
      endTalk();
      endTalk = null;
      portrait.replaceChildren();
      portrait.hidden = true;
      delete root.dataset.talking;
      if (held) focusKite();
    },
  };
  return crewApi;
}

function stageCover(root, cover, setCovered) {
  let coverDispose = null;
  let coverFrom = null;
  const coverApi = {
    /**
     * Shows `render(body)` on the stage over the Studio, titled `title`, with a way back to the diagram; `onBack` hears
     * the student close it with that key (so a phase can offer the way to open it again).
     */
    show({ title, back = 'Back to the diagram', render, onBack = () => {} }) {
      coverApi.hide({ focus: false });
      coverFrom = document.activeElement;
      const heading = element('h2', title, 'board-cover-title');
      heading.id = 'board-cover-title';
      heading.tabIndex = -1;
      const header = element('div', '', 'board-cover-header');
      header.append(heading, button(back, () => { coverApi.hide({ focus: false }); onBack(); }, 'board-cover-back'));
      const body = element('div', '', 'board-cover-body');
      cover.setAttribute('aria-labelledby', heading.id);
      cover.replaceChildren(header, body);
      cover.hidden = false;
      setCovered(true);
      root.dataset.cover = 'true';
      coverDispose = render(body) ?? null;
      return { heading, body };
    },
    hide({ focus = true } = {}) {
      if (cover.hidden) return;
      coverDispose?.();
      coverDispose = null;
      cover.hidden = true;
      cover.replaceChildren();
      setCovered(false);
      delete root.dataset.cover;
      if (focus && coverFrom?.isConnected) coverFrom.focus();
    },
    shown: () => !cover.hidden,
  };
  return coverApi;
}

function hearStudent(root, kiteColumn, { crewVoice, signal }) {
  let frame;
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  // A key that stands for a line of the student's says it, before whatever it does; any other key ends that line.
  const askedInColumn = element('p', '', 'board-student-said');
  root.addEventListener('click', event => {
    const key = event.target.closest?.('button');
    if (!key || key.getAttribute('aria-disabled') === 'true') return;
    cancelAnimationFrame(frame);
    crewVoice.ask(key.textContent);
    askedInColumn.remove();
    // A conversation shows the student's words itself.
    const asked = root.dataset.talking ? null : crewVoice.asked();
    if (!asked?.done) return;
    askedInColumn.textContent = 'You: ' + asked.words;
    // Once the press has drawn its reply (the next frame): an exercise that prints the student's line in Kite's column
    // itself shows it once, not twice (play-through 4, item 20).
    let over = false;
    frame = requestAnimationFrame(() => {
      const shown = [...kiteColumn.querySelectorAll('.board-student-said')].some(line => line !== askedInColumn && line.textContent === askedInColumn.textContent);
      if (!over && !shown) kiteColumn.querySelector('.board-kite-reading')?.append(askedInColumn);
    });
    asked.done.then(() => {
      over = true;
      if (!signal.aborted) askedInColumn.remove();
    });
  }, { capture: true, signal });
}
