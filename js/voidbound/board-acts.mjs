import { button, element } from './board-dom.mjs';
import { compareExpectation, pickableIds } from './board-model.mjs';
import { mountStageTags } from './board-stage-tags.mjs';

const reduced = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const capitalised = text => text.charAt(0).toUpperCase() + text.slice(1);

/** The design element a Studio selection names: `instance:primary` → primary, `host:RailA` → RailA. */
export const selectedId = target => (typeof target?.id === 'string' ? target.id.replace(/^(instance|host|replica):/, '') : null);

/** Every act receives (area, stop, beat, finish, ctx, visit). A visit ends on Back, Next or phase disposal. */
export function createActRenderer(ctx, { signal, playback, reopenView }) {
  const acts = { run: runAct, pick: pickAct, ...ctx.entry.board.acts };
  return (area, stop, beat, finish, visit) => {
    const render = acts[stop.act.kind];
    if (typeof render !== 'function') return null;
    const action = new AbortController();
    const leave = () => action.abort();
    signal.addEventListener('abort', leave, { signal: action.signal });
    const complete = () => { if (!action.signal.aborted) finish(); };
    const dispose = render(area, stop, beat, complete, ctx, { ...visit, signal: action.signal, playback, reopenView });
    if (dispose) action.signal.addEventListener('abort', () => dispose(), { once: true });
    return leave;
  };
}

function statusNote() {
  const note = element('p', '', 'board-act-note');
  note.setAttribute('role', 'status');
  return note;
}

function runAct(area, stop, beat, finish, ctx, { revisited, signal, playback }) {
  const go = button(stop.act.label, perform, 'action board-act-run');
  const note = statusNote();
  area.append(go, note);
  async function perform() {
    go.disabled = true;
    note.textContent = 'Running in the Studio…';
    try {
      await playback.perform(beat, stop, { signal, finish, onReady() { note.textContent = ''; } });
      if (!signal.aborted && revisited) go.disabled = false;
    } catch (error) {
      if (signal.aborted) return;
      note.textContent = 'The run did not start: ' + error.message;
      go.disabled = false;
    }
  }
}

/** Each lost part is highlighted for longer when it was missing from the student's guess. */
function highlightLosses(ctx, facts, targetOf, signal) {
  const { right } = compareExpectation(ctx.state().picked, facts.lost);
  return async () => {
    if (reduced()) return;
    for (const id of facts.lost) {
      if (signal.aborted) return;
      ctx.studio.point(targetOf(id));
      await new Promise(resolve => {
        const timer = setTimeout(done, right.includes(id) ? 500 : 900);
        function done() {
          clearTimeout(timer);
          signal.removeEventListener('abort', done);
          resolve();
        }
        signal.addEventListener('abort', done, { once: true });
      });
    }
  };
}

/** The list and the diagram share one guess. Clicking in the diagram adds a part, the list can remove it. */
function pickList(ctx, { revisited, signal }, note) {
  const { state, change, names, studio } = ctx;
  const design = ctx.entry.board.design();
  const { parts } = ctx.content.board;
  const isHost = id => design.hosts.some(host => host.id === id);
  const targetOf = id => isHost(id) ? { host: id } : { component: id };
  const nodeOf = id => (isHost(id) ? 'host:' : design.instances.some(item => item.id === id) ? 'instance:' : 'replica:') + id;
  const group = element('div', '', 'board-pick');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Parts you expect to lose power');
  const toggles = new Map(pickableIds(design, parts).map(id => {
    const toggle = button(parts?.[id]?.label ?? id, () => {
      setPicked(id, !state().picked.includes(id));
      if (state().picked.includes(id)) studio.point(targetOf(id));
    }, 'board-pick-part');
    toggle.disabled = revisited;
    return [id, toggle];
  }));
  group.append(...toggles.values());
  const tags = mountStageTags(ctx, {
    className: 'board-pick-tags',
    tags: () => state().picked.map(id => ({ node: nodeOf(id), text: 'Your guess', kind: 'picked' })),
  });
  function sync() {
    for (const [id, toggle] of toggles) toggle.setAttribute('aria-pressed', String(state().picked.includes(id)));
    if (state().picked.length) note.textContent = '';
  }
  function setPicked(id, on) {
    change(current => ({ ...current, picked: on ? [...new Set([...current.picked, id])] : current.picked.filter(item => item !== id) }));
    sync();
    tags.update();
  }
  const off = studio.on('select', event => {
    const id = selectedId(event.target);
    const toggle = toggles.get(id);
    if (!toggle || toggle.disabled) return;
    if (state().picked.includes(id)) note.textContent = `${capitalised(names(id))} is in your guess. To take it out, press it in the list.`;
    else setPicked(id, true);
  });
  signal.addEventListener('abort', () => { off(); tags.dispose(); }, { once: true });
  sync();
  return { group, toggles, sync, targetOf };
}

function pickAct(area, stop, beat, finish, ctx, visit) {
  const { revisited, signal, playback, reopenView } = visit;
  const note = statusNote();
  const list = pickList(ctx, visit, note);
  const again = button(stop.act.again ?? stop.act.skip, () => replay(ctx.state().expectation), 'action board-act-commit');
  const commit = button(stop.act.label, () => {
    if (ctx.state().picked.length) return replay('committed');
    note.textContent = 'Nothing is picked yet. Select the parts you expect to go dark, in the diagram or in the list, or skip.';
  }, 'action board-act-commit');
  const skipIt = button(stop.act.skip, () => replay('skipped'), 'board-act-skip');
  // Going back shows the original guess with its replay. Only the replay can be repeated.
  const actions = revisited ? [again] : [commit, skipIt];
  area.append(list.group, ...actions, note);
  const controls = revisited ? actions : [...actions, ...list.toggles.values()];
  async function replay(how) {
    for (const control of controls) control.disabled = true;
    ctx.change(current => ({ ...current, expectation: how }));
    note.textContent = 'Replaying the jump in the Studio…';
    try {
      await playback.perform(beat, stop, {
        signal, finish,
        onReady(facts) {
          note.textContent = '';
          return {
            onDone: () => { if (!signal.aborted) reopenView(); },
            onTick: highlightLosses(ctx, facts, list.targetOf, signal),
          };
        },
      });
      if (!signal.aborted) again.disabled = false;
    } catch (error) {
      if (signal.aborted) return;
      for (const control of controls) control.disabled = false;
      list.sync();
      note.textContent = 'The replay did not start: ' + error.message;
    }
  }
}
