/**
 * One place on the ship (place-model.mjs), the view the room mounts for a step of an exercise with `places`. It shows
 * the backdrop with the arrival line on it, the objective with "Where are we?", the things here as buttons in reading
 * order, the opened thing in one panel, Kite beside it and the leave button. Nothing on the backdrop can be pressed:
 * every thing is a button in the list (design section 24, rule 6).
 *
 * renderPlace(container, ctx) → { update(), missing(), dispose() }, in the room's step-view shape (exercise-room.mjs).
 * ctx is the room's: exercise, entry, stepId, getState, refresh, change, scenario, plus these services, each optional:
 * - session: the crew interview (stakeholder-interview/conversation.mjs) a talk of turns asks; talked() runs after
 *   each question, so the flow can save it;
 * - recorded(lineId, speaker): the clip of a recorded crew line ('intro' is the speaker's opening), or null;
 * - leave(): what the leave button does once the step is done (the room's Continue);
 * - whereAreWe() → [text]: the answer of "Where are we?" (Kite's guide); without it, the step's next action;
 * - mountKite(slot) → { update?(), dispose?() }: Kite's panel in the place. Without it, an exercise with Kite's guide
 *   keeps his panel in its fixed spot in the room, and one without shows the open beat's line and what the last beat
 *   showed;
 * - mountConsole(container), mountInstrument(container) → { update?(), focus?(), dispose?() }: the design console and
 *   the instrument;
 * - notebook: { open() }, the notebook dialog (notebook-view.mjs).
 * A thing's button carries `data-thing` with its id, and the panel `data-thing-panel` with the id of the thing open in
 * it, so Kite's guide can find, ring and focus them.
 *
 * A talk with a crew member opens beside the panel, not in it: the crew interview docked small at the foot of the
 * backdrop (place-crew-talk.mjs), with `data-thing-panel` too. The place's `talkBack` labels its way back ("Back to
 * the bridge"). Kite's own talks open in the panel (place-talk.mjs).
 *
 * placeViews(content) → { [stepId]: renderPlace }, the views for every step of an exercise with places.
 */
import { nextAction, stepDone } from './exercise-loop.mjs';
import { kiteText, openBeat, placeOf, thingsAt } from './place-model.mjs';

let placeCount = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** The room's views for an exercise with places: the place view for each of the five steps. */
export function placeViews(content) {
  return Object.fromEntries(content.places.map(place => [place.step, renderPlace]));
}

export function renderPlace(container, ctx) {
  const place = placeOf(ctx.exercise, ctx.stepId);
  const id = 'place-' + ++placeCount;
  const lifetime = new AbortController();
  const state = () => ctx.getState();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: lifetime.signal });

  const root = element('div', '', 'place-view');
  root.dataset.place = place.id;

  // The backdrop is decoration; the arrival line is its text.
  const backdrop = element('div', '', 'place');
  backdrop.dataset.scene = place.backdrop.scene;
  // A talk with a crew member is docked on the backdrop, above the arrival line.
  const dock = element('section', '', 'place-talk-window');
  dock.id = id + '-talk';
  dock.hidden = true;
  backdrop.append(dock, element('p', place.arrival, 'place-arrival'));

  const objectiveBar = element('div', '', 'place-objective-bar');
  const objective = element('p', '', 'place-objective');
  objective.append(element('span', 'Objective: ', 'place-objective-label'), place.objective);
  const where = element('details', '', 'place-where');
  const whereText = element('div', '', 'place-where-text');
  where.append(element('summary', 'Where are we?'), whereText);
  objectiveBar.append(objective, where);

  const things = element('nav', '', 'place-things');
  things.setAttribute('aria-label', 'Things here');
  const thingList = element('ul');
  things.append(thingList);

  const panel = element('section', '', 'place-panel');
  panel.setAttribute('aria-live', 'off');
  panel.setAttribute('aria-labelledby', id + '-panel-title');
  panel.id = id + '-panel';
  const panelTitle = element('h4', '', 'place-panel-title');
  panelTitle.id = id + '-panel-title';
  panelTitle.tabIndex = -1;
  const panelBody = element('div', '', 'place-panel-body');
  panel.append(panelTitle, panelBody);
  panel.hidden = true;

  const kite = element('aside', '', 'place-kite');
  kite.setAttribute('aria-labelledby', id + '-kite-title');
  const kiteTitle = element('h4', 'Kite', 'place-kite-title');
  kiteTitle.id = id + '-kite-title';
  const kiteShowed = element('p', '', 'place-kite-showed');
  const kiteTodo = element('p', '', 'place-kite-todo');
  kite.append(kiteTitle);
  const kitePanel = ctx.mountKite?.(kite) ?? null;
  if (!kitePanel) kite.append(kiteShowed, kiteTodo);
  // An exercise with Kite's guide keeps his panel in its own fixed spot in the room (guide-view.mjs).
  const ownKite = Boolean(kitePanel) || !ctx.exercise.guide;

  const leaveBar = element('div', '', 'place-leave-bar');
  const leave = element('button', place.leave.label, 'action place-leave');
  leave.type = 'button';
  const leaveNote = element('p', '', 'place-leave-note');
  leaveNote.setAttribute('role', 'status');
  leaveBar.append(leave, leaveNote);

  const announcer = element('p', '', 'sr-only');
  announcer.setAttribute('role', 'status');

  const columns = element('div', '', 'place-columns');
  columns.append(things, panel, ...(ownKite ? [kite] : []));
  root.append(backdrop, objectiveBar, columns, leaveBar, announcer);
  container.append(root);

  // ---------------------------------------------------------------- Things
  const buttons = new Map();
  let opened = null;
  let handle = null;

  function thingButton(thing) {
    const control = element('button', thing.label, 'place-thing');
    control.type = 'button';
    control.dataset.thing = thing.id;
    if (thing.opens === 'notebook') control.setAttribute('aria-haspopup', 'dialog');
    else {
      control.setAttribute('aria-expanded', 'false');
      control.setAttribute('aria-controls', crewTalk(thing) ? dock.id : panel.id);
    }
    on(control, 'click', () => open(thing));
    return control;
  }

  /** Adds the things that became available in their place, announced once; a thing never moves. */
  function syncThings({ announce }) {
    const shown = new Set(thingsAt(place, state().products, state().view).map(thing => thing.id));
    const added = [];
    for (const thing of place.things) {
      const item = buttons.get(thing.id)?.closest('li');
      if (!shown.has(thing.id)) { item?.remove(); continue; }
      if (item?.isConnected) continue;
      const next = place.things.slice(place.things.indexOf(thing) + 1).map(other => buttons.get(other.id)?.closest('li'))
        .find(other => other?.isConnected) ?? null;
      const li = item ?? element('li');
      if (!item) {
        const control = thingButton(thing);
        buttons.set(thing.id, control);
        li.append(control);
      }
      thingList.insertBefore(li, next);
      added.push(thing.label);
    }
    if (announce && added.length) announcer.textContent = 'Now here: ' + added.join(', ') + '.';
  }

  async function contentFor(thing, body) {
    const talk = place.talks?.[thing.opens];
    if (talk?.script) {
      const { mountScriptedTalk } = await import('./place-talk.mjs');
      return mountScriptedTalk(body, { lines: talk.script, ctx, recorded: lineId => ctx.recorded?.(lineId, talk.speaker) ?? null });
    }
    if (thing.opens === 'console') return ctx.mountConsole?.(body) ?? null;
    if (thing.opens === 'instrument') return ctx.mountInstrument?.(body) ?? null;
    return ctx.entry.panels[thing.opens](body, ctx);
  }

  // ---------------------------------------------------------------- Talks with the crew
  const crewTalk = thing => {
    const talk = place.talks?.[thing.opens];
    return talk && talk.speaker !== 'kite' ? talk : null;
  };
  let talking = null;
  let talkHandle = null;

  async function openTalk(thing) {
    if (talking === thing.id) return talkHandle?.focus();
    buttons.get(talking)?.setAttribute('aria-expanded', 'false');
    talking = thing.id;
    buttons.get(thing.id)?.setAttribute('aria-expanded', 'true');
    if (!talkHandle) {
      const { mountCrewTalk } = await import('./place-crew-talk.mjs');
      if (talking !== thing.id || lifetime.signal.aborted || talkHandle) return;
      talkHandle = mountCrewTalk(dock, { ctx, place, onClose: () => closeTalk({ focus: true }) });
    }
    dock.setAttribute('aria-label', thing.label);
    dock.hidden = false;
    talkHandle.show(crewTalk(thing), thing);
  }

  function closeTalk({ focus }) {
    if (!talking) return;
    const control = buttons.get(talking);
    talkHandle?.dispose();
    talkHandle = null;
    talking = null;
    dock.hidden = true;
    dock.replaceChildren();
    control?.setAttribute('aria-expanded', 'false');
    if (focus) control?.focus();
  }

  async function open(thing) {
    if (thing.opens === 'notebook') return ctx.notebook?.open();
    if (crewTalk(thing)) return openTalk(thing);
    if (opened === thing.id) return (handle?.focus ?? (() => panelTitle.focus()))();
    handle?.dispose?.();
    handle = null;
    for (const [thingId, control] of buttons) {
      if (control.getAttribute('aria-controls') === panel.id) control.setAttribute('aria-expanded', String(thingId === thing.id));
    }
    opened = thing.id;
    panel.dataset.thingPanel = thing.id;
    panelTitle.textContent = thing.label;
    const body = element('div');
    panelBody.replaceChildren(body);
    panel.hidden = false;
    const mounted = await contentFor(thing, body);
    if (opened !== thing.id || lifetime.signal.aborted) return mounted?.dispose?.();
    handle = mounted;
    if (handle?.focus) handle.focus();
    else panelTitle.focus();
  }

  // ---------------------------------------------------------------- Kite, Where are we?, leaving
  function renderKite() {
    if (kitePanel) return kitePanel.update?.();
    if (!ownKite) return '';
    const { products, view } = state();
    const beat = openBeat(place, products, view);
    const index = beat ? place.beats.indexOf(beat) : place.beats.length;
    const last = place.beats[index - 1];
    const showed = kiteText(last?.kite?.showed) ?? '';
    const todo = kiteText(beat?.kite?.todo) ?? '';
    const changed = kiteShowed.textContent !== showed || kiteTodo.textContent !== todo;
    kiteShowed.textContent = showed;
    kiteTodo.textContent = todo;
    kiteShowed.hidden = !showed;
    kiteTodo.hidden = !todo;
    return changed ? [showed, todo].filter(Boolean).join(' ') : '';
  }

  function whereAnswer() {
    const { products, view } = state();
    const lines = ctx.whereAreWe?.() ?? [nextAction(ctx.exercise, ctx.stepId, products, view).text];
    whereText.replaceChildren(...lines.map(text => element('p', text)));
  }

  const done = () => stepDone(ctx.exercise, ctx.stepId, state().products, state().view);

  /** What is still missing while the step is open: the open beat's instruction, at the thing it is about. */
  function missing() {
    const { products, view } = state();
    const beat = openBeat(place, products, view);
    if (!beat) return { text: 'Not yet. Next: ' + nextAction(ctx.exercise, ctx.stepId, products, view).text + '.', focus: null };
    const thing = place.things.find(item => item.id === beat.thing);
    const todo = kiteText(beat.kite?.todo) ?? 'Open ' + thing.label + '.';
    return { text: 'Not yet. ' + todo, focus: buttons.get(beat.thing)?.isConnected ? buttons.get(beat.thing) : null };
  }

  on(leave, 'click', () => {
    if (done()) {
      leaveNote.textContent = '';
      return ctx.leave?.();
    }
    const { text, focus } = missing();
    leaveNote.textContent = text;
    focus?.focus();
  });
  on(where, 'toggle', () => { if (where.open) whereAnswer(); });

  function update() {
    syncThings({ announce: true });
    handle?.update?.();
    talkHandle?.update();
    const said = renderKite();
    if (said && !announcer.textContent) announcer.textContent = said;
    if (where.open) whereAnswer();
    leave.setAttribute('aria-disabled', String(!done()));
    if (done()) leaveNote.textContent = '';
  }

  syncThings({ announce: false });
  renderKite();
  leave.setAttribute('aria-disabled', String(!done()));
  return {
    update() {
      announcer.textContent = '';
      update();
    },
    missing,
    dispose() {
      lifetime.abort();
      handle?.dispose?.();
      talkHandle?.dispose();
      kitePanel?.dispose?.();
      root.remove();
    },
  };
}
